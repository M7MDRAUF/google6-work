import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, gt, sql } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import {
  downtimeWindows,
  errorOccurrences,
  jobs,
  newJobEvents,
  notificationOutbox,
  rateLimitEvents,
  schedulerState,
  searchRuns,
  sources,
  titleVariants,
  userJobState,
} from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { ensureCorpusSeeded } from '@/src/lib/discovery-service.ts';
import { evaluateCatchUpNeed, DEFAULT_CADENCE_SECONDS } from '@/lib/scheduler';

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

    const [
      jobCounts,
      newCountRow,
      sinceLastVisitRow,
      sourceCounts,
      titleCountRow,
      rateLimitCountRow,
      errorCountRow,
      trackedCountRow,
      recentRuns,
      recentDowntime,
      recentNewJobs,
      recentNotifications,
    ] = await Promise.all([
      db
        .select({
          eligibility: jobs.eligibility,
          count: sql<number>`count(*)::int`,
        })
        .from(jobs)
        .groupBy(jobs.eligibility),
      db.select({ count: sql<number>`count(*)::int` }).from(newJobEvents),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(newJobEvents)
        .where(gt(newJobEvents.id, lastAckId)),
      db
        .select({
          disposition: sources.disposition,
          count: sql<number>`count(*)::int`,
        })
        .from(sources)
        .groupBy(sources.disposition),
      db.select({ count: sql<number>`count(*)::int` }).from(titleVariants),
      db.select({ count: sql<number>`count(*)::int` }).from(rateLimitEvents),
      db.select({ count: sql<number>`count(*)::int` }).from(errorOccurrences),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(userJobState)
        .where(eq(userJobState.userId, auth.user.id)),
      db.select().from(searchRuns).orderBy(desc(searchRuns.id)).limit(8),
      db.select().from(downtimeWindows).orderBy(desc(downtimeWindows.id)).limit(5),
      db
        .select({
          eventId: newJobEvents.id,
          eventKind: newJobEvents.kind,
          eventCreatedAt: newJobEvents.createdAt,
          job: jobs,
        })
        .from(newJobEvents)
        .innerJoin(jobs, eq(newJobEvents.jobId, jobs.id))
        .orderBy(desc(newJobEvents.id))
        .limit(10),
      db
        .select()
        .from(notificationOutbox)
        .orderBy(desc(notificationOutbox.id))
        .limit(8),
    ]);

    const byElig: Record<string, number> = {};
    let totalJobs = 0;
    for (const r of jobCounts) {
      byElig[r.eligibility] = r.count;
      totalJobs += r.count;
    }

    const byDisposition: Record<string, number> = {};
    let totalSources = 0;
    for (const r of sourceCounts) {
      byDisposition[r.disposition] = r.count;
      totalSources += r.count;
    }

    const catchUp = evaluateCatchUpNeed({
      lastSuccessAt: sched?.lastSuccessCompletedAt ?? null,
      now: new Date(),
      cadenceSeconds: sched?.cadenceSeconds ?? DEFAULT_CADENCE_SECONDS,
      paused: sched?.paused ?? false,
    });

    return NextResponse.json({
      user: {
        email: auth.user.email,
        displayName: auth.user.displayName,
      },
      metrics: {
        totalJobs,
        matchJobs: byElig.MATCH ?? 0,
        reviewJobs: byElig.REVIEW ?? 0,
        internJobs: byElig.INTERN ?? 0,
        totalNewEvents: newCountRow[0]?.count ?? 0,
        unseenSinceLastVisit: sinceLastVisitRow[0]?.count ?? 0,
        totalSources,
        enabledSources: byDisposition.enabled ?? 0,
        manualSources: byDisposition.manual ?? 0,
        titleVariantsTotal: titleCountRow[0]?.count ?? 0,
        rateLimitsTotal: rateLimitCountRow[0]?.count ?? 0,
        errorsTotal: errorCountRow[0]?.count ?? 0,
        trackedJobs: trackedCountRow[0]?.count ?? 0,
      },
      scheduler: sched,
      catchUp,
      recentRuns,
      recentDowntime,
      recentNewJobs,
      recentNotifications,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load overview data' }, { status: 500 });
  }
}
