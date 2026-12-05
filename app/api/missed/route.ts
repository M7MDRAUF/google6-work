import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, gt, sql } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import { downtimeWindows, jobs, newJobEvents, schedulerState } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { ensureCorpusSeeded } from '@/src/lib/discovery-service.ts';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await ensureCorpusSeeded();
    const [sched] = await db
      .select()
      .from(schedulerState)
      .where(eq(schedulerState.id, 1))
      .limit(1);

    const lastAckId = sched?.lastAcknowledgedEventId ?? 0;

    const [windows, catchUpJobs, sinceLastVisit] = await Promise.all([
      db.select().from(downtimeWindows).orderBy(desc(downtimeWindows.id)).limit(25),
      db
        .select({
          eventId: newJobEvents.id,
          kind: newJobEvents.kind,
          eventCreatedAt: newJobEvents.createdAt,
          runId: newJobEvents.runId,
          job: jobs,
        })
        .from(newJobEvents)
        .innerJoin(jobs, eq(newJobEvents.jobId, jobs.id))
        .where(eq(newJobEvents.kind, 'catch_up_new'))
        .orderBy(desc(newJobEvents.id))
        .limit(100),
      db
        .select({
          eventId: newJobEvents.id,
          kind: newJobEvents.kind,
          eventCreatedAt: newJobEvents.createdAt,
          runId: newJobEvents.runId,
          job: jobs,
        })
        .from(newJobEvents)
        .innerJoin(jobs, eq(newJobEvents.jobId, jobs.id))
        .where(gt(newJobEvents.id, lastAckId))
        .orderBy(desc(newJobEvents.id))
        .limit(100),
    ]);

    return NextResponse.json({
      lastAcknowledgedEventId: lastAckId,
      downtimeWindows: windows,
      catchUpJobs,
      sinceLastVisit,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load missed-while-offline data' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await ensureCorpusSeeded();
    const [maxRow] = await db
      .select({ maxId: sql<number>`coalesce(max(${newJobEvents.id}), 0)::int` })
      .from(newJobEvents);

    const nextCursor = maxRow?.maxId ?? 0;
    const [updated] = await db
      .update(schedulerState)
      .set({
        lastAcknowledgedEventId: nextCursor,
        updatedAt: new Date(),
      })
      .where(eq(schedulerState.id, 1))
      .returning();

    return NextResponse.json({
      acknowledgedUpTo: nextCursor,
      scheduler: updated,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to acknowledge unseen jobs' }, { status: 500 });
  }
}
