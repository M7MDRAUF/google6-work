import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({ status: 'ready', timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ status: 'degraded', error: 'Database unavailable' }, { status: 503 });
  }
}
