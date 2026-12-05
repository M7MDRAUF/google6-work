import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import { rateLimitEvents } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const format = req.nextUrl.searchParams.get('format') || '';
    const events = await db
      .select()
      .from(rateLimitEvents)
      .orderBy(desc(rateLimitEvents.id))
      .limit(200);

    if (format === 'csv') {
      const header = [
        'id',
        'createdAt',
        'host',
        'urlRedacted',
        'httpStatus',
        'retryAfterRaw',
        'retryAfterKind',
        'retryAfterMs',
        'policyFloorMs',
        'computedDelayMs',
        'jitterMs',
        'scheduledRetryAt',
        'attemptNo',
        'terminalDisposition',
      ];
      const csv = [
        header.join(','),
        ...events.map((e) =>
          [
            e.id,
            new Date(e.createdAt).toISOString(),
            e.host,
            e.urlRedacted,
            e.httpStatus,
            e.retryAfterRaw ?? '',
            e.retryAfterKind,
            e.retryAfterMs ?? '',
            e.policyFloorMs,
            e.computedDelayMs,
            e.jitterMs,
            new Date(e.scheduledRetryAt).toISOString(),
            e.attemptNo,
            e.terminalDisposition,
          ]
            .map(csvEscape)
            .join(','),
        ),
      ].join('\n');

      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="rate-limit-events.csv"',
        },
      });
    }

    if (format === 'json') {
      return new NextResponse(JSON.stringify(events, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="rate-limit-events.json"',
        },
      });
    }

    return NextResponse.json({ total: events.length, events });
  } catch {
    return NextResponse.json({ error: 'Failed to load rate limit events' }, { status: 500 });
  }
}
