import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'puget-sound-career-radar',
    timestamp: new Date().toISOString(),
  });
}
