import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import { schedulerState } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { ensureCorpusSeeded } from '@/src/lib/discovery-service.ts';
import { evaluateCatchUpNeed, DEFAULT_CADENCE_SECONDS } from '@/lib/scheduler';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await ensureCorpusSeeded();
    const [state] = await db.select().from(schedulerState).where(eq(schedulerState.id, 1)).limit(1);
    const now = new Date();
    const catchUp = evaluateCatchUpNeed({
      lastSuccessAt: state?.lastSuccessCompletedAt ?? null,
      now,
      cadenceSeconds: state?.cadenceSeconds ?? DEFAULT_CADENCE_SECONDS,
      paused: state?.paused ?? false,
    });
    return NextResponse.json({
      status: state?.paused ? 'paused' : catchUp.needsCatchUp ? 'catch_up_due' : 'healthy',
      scheduler: state,
      catchUp,
      timestamp: now.toISOString(),
    });
  } catch {
    return NextResponse.json({ error: 'Unable to read scheduler health' }, { status: 500 });
  }
}
