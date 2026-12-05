import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiAuth } from '@/src/lib/auth.ts';
import { addJobManuallyOrByUrl } from '@/src/lib/discovery-service.ts';

const addJobSchema = z.object({
  url: z.string().url().max(2048),
  titleOverride: z.string().max(240).optional(),
  companyOverride: z.string().max(180).optional(),
  locationOverride: z.string().max(240).optional(),
  descriptionOverride: z.string().max(12000).optional(),
  compensationOverride: z.string().max(160).optional(),
  employmentTypeOverride: z.string().max(60).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof addJobSchema>;
  try {
    body = addJobSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Please provide a valid HTTPS job URL.' }, { status: 400 });
  }

  try {
    const res = await addJobManuallyOrByUrl(body);
    if (!res.ok) {
      return NextResponse.json(
        { error: res.error, manualRequired: Boolean(res.manualRequired) },
        { status: 422 },
      );
    }
    return NextResponse.json(res, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to add job record' }, { status: 500 });
  }
}
