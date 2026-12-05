import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/src/db/index.ts';
import { schedulerState, settingsAudit } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { ensureCorpusSeeded } from '@/src/lib/discovery-service.ts';
import { evaluateCatchUpNeed, DEFAULT_CADENCE_SECONDS } from '@/lib/scheduler';

const patchSchedulerSchema = z.object({
  paused: z.boolean().optional(),
  pauseReason: z.string().max(240).nullable().optional(),
  cadenceSeconds: z.number().int().min(1800).max(86400).optional(),
  reason: z.string().max(240).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await ensureCorpusSeeded();
    const [state] = await db
      .select()
      .from(schedulerState)
      .where(eq(schedulerState.id, 1))
      .limit(1);

    const catchUp = evaluateCatchUpNeed({
      lastSuccessAt: state?.lastSuccessCompletedAt ?? null,
      now: new Date(),
      cadenceSeconds: state?.cadenceSeconds ?? DEFAULT_CADENCE_SECONDS,
      paused: state?.paused ?? false,
    });

    return NextResponse.json({ scheduler: state, catchUp });
  } catch {
    return NextResponse.json({ error: 'Failed to load scheduler state' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof patchSchedulerSchema>;
  try {
    body = patchSchedulerSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid scheduler update payload' }, { status: 400 });
  }

  try {
    await ensureCorpusSeeded();
    const [existing] = await db
      .select()
      .from(schedulerState)
      .where(eq(schedulerState.id, 1))
      .limit(1);

    const nextPaused = body.paused === undefined ? existing.paused : body.paused;
    const nextCadence = body.cadenceSeconds ?? existing.cadenceSeconds;
    const nextPauseReason =
      body.pauseReason === undefined ? existing.pauseReason : body.pauseReason;

    const [updated] = await db
      .update(schedulerState)
      .set({
        paused: nextPaused,
        pauseReason: nextPaused ? nextPauseReason || 'Paused by operator' : null,
        cadenceSeconds: nextCadence,
        updatedAt: new Date(),
      })
      .where(eq(schedulerState.id, 1))
      .returning();

    await db.insert(settingsAudit).values({
      actor: auth.user.email,
      settingKey: 'scheduler.config',
      oldValue: {
        paused: existing.paused,
        cadenceSeconds: existing.cadenceSeconds,
      },
      newValue: {
        paused: nextPaused,
        cadenceSeconds: nextCadence,
      },
      reason: body.reason || 'Updated via Scheduler Console',
    });

    return NextResponse.json({ scheduler: updated });
  } catch {
    return NextResponse.json({ error: 'Failed to update scheduler state' }, { status: 500 });
  }
}
