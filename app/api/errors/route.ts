import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import { errorOccurrences } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const errors = await db
      .select()
      .from(errorOccurrences)
      .orderBy(desc(errorOccurrences.id))
      .limit(200);

    return NextResponse.json({ total: errors.length, errors });
  } catch {
    return NextResponse.json({ error: 'Failed to load error occurrences' }, { status: 500 });
  }
}
