import { NextRequest } from 'next/server';
import { and, asc, eq, gt } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import { searchRuns, systemEvents } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const runId = Number.parseInt(id, 10);
  if (!Number.isFinite(runId) || runId <= 0) {
    return new Response('Invalid run ID', { status: 400 });
  }

  const lastEventIdHeader =
    req.headers.get('last-event-id') || req.nextUrl.searchParams.get('after') || '0';
  let cursor = Number.parseInt(lastEventIdHeader, 10);
  if (!Number.isFinite(cursor) || cursor < 0) cursor = 0;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // stream already closed
        }
      };

      const pollOnce = async (): Promise<boolean> => {
        const events = await db
          .select()
          .from(systemEvents)
          .where(and(eq(systemEvents.runId, runId), gt(systemEvents.id, cursor)))
          .orderBy(asc(systemEvents.id))
          .limit(200);

        for (const ev of events) {
          cursor = ev.id;
          const data = JSON.stringify({
            id: ev.id,
            runId: ev.runId,
            type: ev.type,
            payload: ev.payload,
            createdAt: ev.createdAt,
          });
          send(`id: ${ev.id}\nevent: ${ev.type}\ndata: ${data}\n\n`);
        }

        const [run] = await db
          .select({ state: searchRuns.state })
          .from(searchRuns)
          .where(eq(searchRuns.id, runId))
          .limit(1);

        if (!run) return true;
        return ['succeeded', 'partial', 'failed', 'failed_offline', 'cancelled', 'interrupted'].includes(
          run.state,
        );
      };

      try {
        // Immediate replay from persisted system_events
        let isTerminal = await pollOnce();
        let ticks = 0;
        while (!isTerminal && ticks < 20 && !req.signal.aborted) {
          ticks += 1;
          send(`: keepalive ${Date.now()}\n\n`);
          await new Promise((r) => setTimeout(r, 1000));
          isTerminal = await pollOnce();
        }
        send(`event: stream.end\ndata: ${JSON.stringify({ runId, cursor, terminal: isTerminal })}\n\n`);
      } catch {
        send(`event: stream.error\ndata: ${JSON.stringify({ error: 'Stream interrupted' })}\n\n`);
      } finally {
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
