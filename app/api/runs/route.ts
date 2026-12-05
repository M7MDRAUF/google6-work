import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/src/db/index.ts';
import { searchRuns } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { ensureCorpusSeeded, executeDiscoveryRun } from '@/src/lib/discovery-service.ts';

const createRunSchema = z.object({
  kind: z
    .enum(['baseline', 'manual', 'scheduled', 'startup_catch_up', 'offline_catch_up'])
    .default('manual'),
  trigger: z.string().max(80).default('ui_manual'),
  maxBoards: z.number().int().min(1).max(20).optional(),
  simulatedGapSeconds: z.number().int().min(7201).max(86400 * 7).optional(),
  simulateOffline: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await ensureCorpusSeeded();
    const runs = await db.select().from(searchRuns).orderBy(desc(searchRuns.id)).limit(50);
    return NextResponse.json({ runs });
  } catch {
    return NextResponse.json({ error: 'Failed to load runs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof createRunSchema>;
  try {
    const raw = await req.json().catch(() => ({}));
    body = createRunSchema.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid run trigger payload' }, { status: 400 });
  }

  try {
    const run = await executeDiscoveryRun({
      kind: body.kind,
      trigger: `${body.trigger}:${auth.user.email}`,
      maxBoards: body.maxBoards ?? 12,
      simulatedGapSeconds: body.simulatedGapSeconds,
      simulateOffline: body.simulateOffline,
    });
    return NextResponse.json({ run }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Discovery run failed to execute' }, { status: 500 });
  }
}
