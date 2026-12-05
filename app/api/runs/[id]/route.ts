import { NextRequest, NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import {
  errorOccurrences,
  rateLimitEvents,
  searchRuns,
  sourceAttempts,
  systemEvents,
} from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const runId = Number.parseInt(id, 10);
  if (!Number.isFinite(runId) || runId <= 0) {
    return NextResponse.json({ error: 'Invalid run ID' }, { status: 400 });
  }

  try {
    const [run] = await db
      .select()
      .from(searchRuns)
      .where(eq(searchRuns.id, runId))
      .limit(1);

    if (!run) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 });
    }

    const [attempts, rateLimits, errors, events] = await Promise.all([
      db
        .select()
        .from(sourceAttempts)
        .where(eq(sourceAttempts.runId, runId))
        .orderBy(asc(sourceAttempts.id)),
      db
        .select()
        .from(rateLimitEvents)
        .where(eq(rateLimitEvents.runId, runId))
        .orderBy(desc(rateLimitEvents.id)),
      db
        .select()
        .from(errorOccurrences)
        .where(eq(errorOccurrences.runId, runId))
        .orderBy(desc(errorOccurrences.id)),
      db
        .select()
        .from(systemEvents)
        .where(eq(systemEvents.runId, runId))
        .orderBy(asc(systemEvents.id)),
    ]);

    return NextResponse.json({
      run,
      attempts,
      rateLimits,
      errors,
      events,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load run snapshot' }, { status: 500 });
  }
}
