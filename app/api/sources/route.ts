import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/src/db/index.ts';
import { settingsAudit, sources } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { ensureCorpusSeeded } from '@/src/lib/discovery-service.ts';

const patchSourceSchema = z.object({
  id: z.number().int().positive(),
  disposition: z.enum(['enabled', 'disabled', 'manual', 'pending_probe', 'quarantined']),
  reason: z.string().max(300).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await ensureCorpusSeeded();
    const sp = req.nextUrl.searchParams;
    const disposition = sp.get('disposition') || '';
    const family = sp.get('family') || '';
    const origin = sp.get('origin') || '';
    const q = (sp.get('q') || '').trim();

    const conditions = [];
    if (disposition) conditions.push(eq(sources.disposition, disposition));
    if (family) conditions.push(eq(sources.atsFamily, family));
    if (origin) conditions.push(eq(sources.origin, origin));
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(sources.host, pattern),
          ilike(sources.rawValue, pattern),
          ilike(sources.site, pattern),
          ilike(sources.sourceKey, pattern),
        ),
      );
    }

    const rows = await db
      .select()
      .from(sources)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(sources.id))
      .limit(500);

    return NextResponse.json({ total: rows.length, sources: rows });
  } catch {
    return NextResponse.json({ error: 'Failed to load sources' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof patchSourceSchema>;
  try {
    body = patchSourceSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid source update payload' }, { status: 400 });
  }

  try {
    const [existing] = await db
      .select()
      .from(sources)
      .where(eq(sources.id, body.id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: 'Source not found' }, { status: 404 });
    }

    const [updated] = await db
      .update(sources)
      .set({
        disposition: body.disposition,
        dispositionReason: body.reason || existing.dispositionReason,
        updatedAt: new Date(),
      })
      .where(eq(sources.id, body.id))
      .returning();

    await db.insert(settingsAudit).values({
      actor: auth.user.email,
      settingKey: `source:${existing.sourceKey}`,
      oldValue: { disposition: existing.disposition },
      newValue: { disposition: body.disposition },
      reason: body.reason || 'Updated from Source Registry',
    });

    return NextResponse.json({ source: updated });
  } catch {
    return NextResponse.json({ error: 'Failed to update source disposition' }, { status: 500 });
  }
}
