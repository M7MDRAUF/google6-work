import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/src/db/index.ts';
import { applicationEvents, jobs, userJobState } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';

const patchSchema = z.object({
  viewed: z.boolean().optional(),
  dismissed: z.boolean().optional(),
  saved: z.boolean().optional(),
  applied: z.boolean().optional(),
  applicationStatus: z
    .enum(['saved', 'applied', 'interviewing', 'offer', 'rejected', 'withdrawn'])
    .nullable()
    .optional(),
  note: z.string().max(4000).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const jobId = Number.parseInt(id, 10);
  if (!Number.isFinite(jobId) || jobId <= 0) {
    return NextResponse.json({ error: 'Invalid job ID' }, { status: 400 });
  }

  let body: z.infer<typeof patchSchema>;
  try {
    body = patchSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 });
  }

  try {
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const [existing] = await db
      .select()
      .from(userJobState)
      .where(and(eq(userJobState.userId, auth.user.id), eq(userJobState.jobId, jobId)))
      .limit(1);

    const now = new Date();
    const nextViewedAt =
      body.viewed === undefined ? existing?.viewedAt ?? null : body.viewed ? now : null;
    const nextDismissedAt =
      body.dismissed === undefined ? existing?.dismissedAt ?? null : body.dismissed ? now : null;
    const nextSavedAt =
      body.saved === undefined ? existing?.savedAt ?? null : body.saved ? now : null;
    const nextAppliedAt =
      body.applied === undefined ? existing?.appliedAt ?? null : body.applied ? now : null;
    const nextStatus =
      body.applicationStatus === undefined
        ? existing?.applicationStatus ?? (body.applied ? 'applied' : body.saved ? 'saved' : null)
        : body.applicationStatus;
    const nextNote = body.note === undefined ? existing?.note ?? null : body.note;

    let updated;
    if (!existing) {
      [updated] = await db
        .insert(userJobState)
        .values({
          userId: auth.user.id,
          jobId,
          viewedAt: nextViewedAt,
          dismissedAt: nextDismissedAt,
          savedAt: nextSavedAt,
          appliedAt: nextAppliedAt,
          applicationStatus: nextStatus,
          applicationStatusAt: nextStatus ? now : null,
          note: nextNote,
          updatedAt: now,
        })
        .returning();
    } else {
      [updated] = await db
        .update(userJobState)
        .set({
          viewedAt: nextViewedAt,
          dismissedAt: nextDismissedAt,
          savedAt: nextSavedAt,
          appliedAt: nextAppliedAt,
          applicationStatus: nextStatus,
          applicationStatusAt:
            nextStatus !== existing.applicationStatus ? now : existing.applicationStatusAt,
          note: nextNote,
          updatedAt: now,
        })
        .where(eq(userJobState.id, existing.id))
        .returning();
    }

    if (nextStatus && nextStatus !== existing?.applicationStatus) {
      await db.insert(applicationEvents).values({
        userId: auth.user.id,
        jobId,
        fromStatus: existing?.applicationStatus ?? null,
        toStatus: nextStatus,
        note: body.note ?? null,
      });
    }

    return NextResponse.json({ state: updated });
  } catch {
    return NextResponse.json({ error: 'Failed to update job state' }, { status: 500 });
  }
}
