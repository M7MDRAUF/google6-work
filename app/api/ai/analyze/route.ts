import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/src/db/index.ts';
import { jobs } from '@/src/db/schema.ts';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { runHighThinkingAnalysis } from '@/src/lib/gemini.ts';

const analyzeSchema = z.object({
  mode: z.enum(['job_fit', 'portfolio_strategy', 'custom_query']).default('custom_query'),
  jobId: z.number().int().positive().optional(),
  prompt: z.string().min(4).max(2000),
});

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof analyzeSchema>;
  try {
    body = analyzeSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Please provide an analysis prompt (4–2000 characters).' }, { status: 400 });
  }

  try {
    let contextSummary = '';

    if (body.jobId) {
      const [job] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, body.jobId))
        .limit(1);

      if (!job) {
        return NextResponse.json({ error: 'Selected job was not found.' }, { status: 404 });
      }

      contextSummary = [
        `Company: ${job.company}`,
        `Title: ${job.titleRaw}`,
        `Eligibility: ${job.eligibility} (Relevance: ${job.relevanceScore}/100)`,
        `Locations Raw: ${job.locationsRaw.join(' | ') || 'Not stated'}`,
        `Geography Class: ${job.geographyClass} (${job.geographyPlace || 'Not stated'})`,
        `Corridors: ${job.corridorTags.join(', ') || 'None matched'}`,
        `Workplace Type: ${job.workplaceType} | Employment Type: ${job.employmentType}`,
        `Published Compensation: ${job.compensationRaw || 'Not stated'} (WA payRangeMissing=${job.payRangeMissing})`,
        `Posted At: ${job.postedAt ? new Date(job.postedAt).toISOString() : 'Not stated'} (Confidence: ${job.postedAtConfidence})`,
        `First Seen At: ${new Date(job.firstSeenAt).toISOString()}`,
        `Experience Evaluation: ${job.experienceDecision} (${job.experienceEvidence || 'Not stated'})`,
        `Eligibility Facts: Citizenship=${job.eligibilityFacts.citizenship}; Clearance=${job.eligibilityFacts.clearance}; Sponsorship=${job.eligibilityFacts.sponsorship}; WorkAuth=${job.eligibilityFacts.workAuthorization}`,
        `Reason Codes: ${job.reasonCodes.join(', ')}`,
        `Description Excerpt:\n${job.descriptionText.slice(0, 3500)}`,
      ].join('\n');
    } else {
      const topJobs = await db
        .select()
        .from(jobs)
        .orderBy(desc(jobs.relevanceScore), desc(jobs.firstSeenAt))
        .limit(20);

      if (topJobs.length === 0) {
        contextSummary =
          'No live jobs have been ingested into Cloud SQL yet. Provide strategic Puget Sound early-career guidance grounded in Sound Transit Link 1 Line (Lynnwood to Federal Way incl. Pinehurst), Link 2 Line Crosslake (Judkins Park, Mercer Island, Bellevue, Redmond), and verified public ATS boards.';
      } else {
        contextSummary = [
          `Top ${topJobs.length} currently indexed Puget Sound early-career postings:`,
          ...topJobs.map(
            (j, idx) =>
              `${idx + 1}. [${j.eligibility} | Score ${j.relevanceScore}] ${j.company} — ${j.titleRaw} | Geo: ${j.geographyClass} (${j.geographyPlace || 'Not stated'}) | Workplace: ${j.workplaceType} | Comp: ${j.compensationRaw || 'Not stated'} | Posted: ${j.postedAt ? new Date(j.postedAt).toISOString().slice(0, 10) : 'Not stated'}`,
          ),
        ].join('\n');
      }
    }

    const result = await runHighThinkingAnalysis({
      mode: body.mode,
      prompt: body.prompt,
      contextSummary,
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: 'High-thinking analysis could not be completed at this time.' },
      { status: 500 },
    );
  }
}
