import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/src/db/index.ts';
import {
  appSettings,
  companyRules,
  notificationOutbox,
  savedViews,
  settingsAudit,
} from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { ensureCorpusSeeded } from '@/src/lib/discovery-service.ts';
import { normalizeCompanyName } from '@/lib/qualification';

const updateSettingsSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update_setting'),
    key: z.string().min(2).max(80),
    value: z.union([z.boolean(), z.string().max(120), z.number()]),
    reason: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal('upsert_company_rule'),
    companyName: z.string().min(1).max(160),
    rule: z.enum(['allow', 'block', 'watch']),
    reason: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal('delete_company_rule'),
    id: z.number().int().positive(),
  }),
  z.object({
    action: z.literal('create_saved_view'),
    name: z.string().min(1).max(80),
    filterState: z.record(z.string(), z.string()),
    sort: z.string().max(40).default('relevance_desc'),
  }),
  z.object({
    action: z.literal('delete_saved_view'),
    id: z.number().int().positive(),
  }),
]);

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await ensureCorpusSeeded();
    const [settingsRows, rules, views, inbox, audit] = await Promise.all([
      db.select().from(appSettings),
      db
        .select()
        .from(companyRules)
        .where(eq(companyRules.userId, auth.user.id))
        .orderBy(desc(companyRules.id)),
      db
        .select()
        .from(savedViews)
        .where(eq(savedViews.userId, auth.user.id))
        .orderBy(desc(savedViews.id)),
      db.select().from(notificationOutbox).orderBy(desc(notificationOutbox.id)).limit(40),
      db.select().from(settingsAudit).orderBy(desc(settingsAudit.id)).limit(40),
    ]);

    const settingsMap: Record<string, unknown> = {};
    for (const s of settingsRows) settingsMap[s.key] = s.value;

    return NextResponse.json({
      settings: settingsMap,
      companyRules: rules,
      savedViews: views,
      notifications: inbox,
      audit,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof updateSettingsSchema>;
  try {
    body = updateSettingsSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid settings payload' }, { status: 400 });
  }

  try {
    await ensureCorpusSeeded();

    if (body.action === 'update_setting') {
      const [existing] = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, body.key))
        .limit(1);

      await db
        .insert(appSettings)
        .values({ key: body.key, value: body.value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: body.value, updatedAt: new Date() },
        });

      await db.insert(settingsAudit).values({
        actor: auth.user.email,
        settingKey: body.key,
        oldValue: existing?.value ?? null,
        newValue: body.value,
        reason: body.reason || 'Updated via Settings',
      });

      return NextResponse.json({ ok: true, key: body.key, value: body.value });
    }

    if (body.action === 'upsert_company_rule') {
      const norm = normalizeCompanyName(body.companyName);
      if (!norm) {
        return NextResponse.json({ error: 'Company name is required' }, { status: 400 });
      }
      const [rule] = await db
        .insert(companyRules)
        .values({
          userId: auth.user.id,
          companyName: body.companyName.trim(),
          companyNormalized: norm,
          rule: body.rule,
          reason: body.reason?.trim() || null,
        })
        .onConflictDoUpdate({
          target: [companyRules.userId, companyRules.companyNormalized],
          set: {
            companyName: body.companyName.trim(),
            rule: body.rule,
            reason: body.reason?.trim() || null,
          },
        })
        .returning();

      await db.insert(settingsAudit).values({
        actor: auth.user.email,
        settingKey: `company_rule:${norm}`,
        oldValue: null,
        newValue: { companyName: body.companyName.trim(), rule: body.rule },
        reason: body.reason || 'Company rule saved',
      });

      return NextResponse.json({ ok: true, rule });
    }

    if (body.action === 'delete_company_rule') {
      await db
        .delete(companyRules)
        .where(and(eq(companyRules.id, body.id), eq(companyRules.userId, auth.user.id)));
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'create_saved_view') {
      const [view] = await db
        .insert(savedViews)
        .values({
          userId: auth.user.id,
          name: body.name.trim(),
          filterState: body.filterState,
          sort: body.sort,
        })
        .returning();
      return NextResponse.json({ ok: true, view });
    }

    if (body.action === 'delete_saved_view') {
      await db
        .delete(savedViews)
        .where(and(eq(savedViews.id, body.id), eq(savedViews.userId, auth.user.id)));
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Failed to save settings change' }, { status: 500 });
  }
}
