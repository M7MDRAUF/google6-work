import { NextRequest, NextResponse } from 'next/server';
import { and, asc, desc, eq, ilike, isNotNull, or } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import {
  companyRules,
  jobs,
  newJobEvents,
  userJobState,
} from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { ensureCorpusSeeded } from '@/src/lib/discovery-service.ts';

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await ensureCorpusSeeded();
    const sp = req.nextUrl.searchParams;
    const tab = sp.get('tab') || 'all'; // new | all | review | intern | closing | saved | applied
    const q = (sp.get('q') || '').trim();
    const geo = sp.get('geo') || '';
    const workplace = sp.get('workplace') || '';
    const employment = sp.get('employment') || '';
    const ats = sp.get('ats') || '';
    const sort = sp.get('sort') || 'relevance_desc';
    const format = sp.get('format') || '';
    const showDismissed = sp.get('dismissed') === '1';

    const conditions = [];

    if (tab === 'review') {
      conditions.push(eq(jobs.eligibility, 'REVIEW'));
    } else if (tab === 'intern') {
      conditions.push(eq(jobs.eligibility, 'INTERN'));
    } else if (tab === 'closing') {
      conditions.push(isNotNull(jobs.closingAt));
    }

    if (geo) conditions.push(eq(jobs.geographyClass, geo));
    if (workplace) conditions.push(eq(jobs.workplaceType, workplace));
    if (employment) conditions.push(eq(jobs.employmentType, employment));
    if (ats) conditions.push(eq(jobs.atsFamily, ats));

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(jobs.titleRaw, pattern),
          ilike(jobs.company, pattern),
          ilike(jobs.geographyPlace, pattern),
          ilike(jobs.descriptionText, pattern),
        ),
      );
    }

    const orderByClause = (() => {
      switch (sort) {
        case 'title_asc':
          return [asc(jobs.titleRaw), desc(jobs.id)];
        case 'title_desc':
          return [desc(jobs.titleRaw), desc(jobs.id)];
        case 'company_asc':
          return [asc(jobs.company), asc(jobs.titleRaw)];
        case 'company_desc':
          return [desc(jobs.company), asc(jobs.titleRaw)];
        case 'newest':
          return [desc(jobs.firstSeenAt), desc(jobs.id)];
        case 'posted_desc':
          return [desc(jobs.postedAt), desc(jobs.firstSeenAt)];
        case 'closing_asc':
          return [asc(jobs.closingAt), desc(jobs.relevanceScore)];
        case 'relevance_desc':
        default:
          return [desc(jobs.relevanceScore), desc(jobs.firstSeenAt)];
      }
    })();

    const rows = await db
      .select({
        job: jobs,
        newEvent: newJobEvents,
        userState: userJobState,
      })
      .from(jobs)
      .leftJoin(newJobEvents, eq(newJobEvents.jobId, jobs.id))
      .leftJoin(
        userJobState,
        and(eq(userJobState.jobId, jobs.id), eq(userJobState.userId, auth.user.id)),
      )
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(...orderByClause)
      .limit(350);

    const rules = await db
      .select()
      .from(companyRules)
      .where(eq(companyRules.userId, auth.user.id));
    const ruleMap = new Map(rules.map((r) => [r.companyNormalized, r.rule]));

    const filtered = rows
      .filter((r) => {
        const rule = ruleMap.get(r.job.companyNormalized);
        if (rule === 'block') return false;
        if (!showDismissed && r.userState?.dismissedAt) return false;
        if (tab === 'new' && !r.newEvent) return false;
        if (tab === 'saved' && !r.userState?.savedAt && r.userState?.applicationStatus !== 'saved') {
          return false;
        }
        if (
          tab === 'applied' &&
          !r.userState?.appliedAt &&
          !['applied', 'interviewing', 'offer', 'rejected', 'withdrawn'].includes(
            r.userState?.applicationStatus || '',
          )
        ) {
          return false;
        }
        return true;
      })
      .map((r) => ({
        ...r.job,
        isNew: Boolean(r.newEvent),
        newEventId: r.newEvent?.id ?? null,
        newEventKind: r.newEvent?.kind ?? null,
        companyRule: ruleMap.get(r.job.companyNormalized) ?? null,
        userState: r.userState ?? null,
      }));

    if (format === 'csv') {
      const header = [
        'id',
        'company',
        'title',
        'eligibility',
        'relevanceScore',
        'geographyClass',
        'geographyPlace',
        'workplaceType',
        'employmentType',
        'compensationRaw',
        'postedAt',
        'firstSeenAt',
        'applicationStatus',
        'detailUrl',
      ];
      const csvLines = [
        header.join(','),
        ...filtered.map((j) =>
          [
            j.id,
            j.company,
            j.titleRaw,
            j.eligibility,
            j.relevanceScore,
            j.geographyClass,
            j.geographyPlace ?? '',
            j.workplaceType,
            j.employmentType,
            j.compensationRaw ?? 'Not stated',
            j.postedAt ? new Date(j.postedAt).toISOString() : 'Not stated',
            new Date(j.firstSeenAt).toISOString(),
            j.userState?.applicationStatus ?? '',
            j.detailUrl,
          ]
            .map(csvEscape)
            .join(','),
        ),
      ].join('\n');

      return new NextResponse(csvLines, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="puget-sound-jobs.csv"',
        },
      });
    }

    if (format === 'json') {
      return new NextResponse(JSON.stringify(filtered, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="puget-sound-jobs.json"',
        },
      });
    }

    return NextResponse.json({
      total: filtered.length,
      jobs: filtered,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load jobs' }, { status: 500 });
  }
}
