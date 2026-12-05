export function formatPacific(value: string | Date | null | undefined): string {
  if (!value) return 'Not stated';
  const dt = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(dt.getTime())) return 'Not stated';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(dt);
}

export function formatShortDate(value: string | Date | null | undefined): string {
  if (!value) return 'Not stated';
  const dt = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(dt.getTime())) return 'Not stated';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  }).format(dt);
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function eligibilityTextClass(eligibility: string): string {
  switch (eligibility) {
    case 'MATCH':
      return 'text-emerald-700 font-semibold';
    case 'MATCH_E':
      return 'text-[#0F4C5C] font-semibold';
    case 'REVIEW':
      return 'text-amber-700 font-semibold';
    case 'INTERN':
      return 'text-sky-700 font-semibold';
    case 'EXCLUDE':
      return 'text-slate-500 font-medium';
    default:
      return 'text-slate-600';
  }
}

export function runStateTextClass(state: string): string {
  switch (state) {
    case 'succeeded':
      return 'text-emerald-700 font-semibold';
    case 'partial':
      return 'text-amber-700 font-semibold';
    case 'running':
    case 'queued':
      return 'text-[#0F4C5C] font-semibold';
    case 'failed':
    case 'failed_offline':
    case 'interrupted':
      return 'text-red-700 font-semibold';
    default:
      return 'text-slate-600';
  }
}

export async function downloadAuthenticatedFile(
  authFetch: (input: string, init?: RequestInit) => Promise<Response>,
  url: string,
  filename: string,
) {
  const res = await authFetch(url);
  if (!res.ok) return;
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}
