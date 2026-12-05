import { createHash } from 'crypto';

// Tracking params removed during URL canonicalization (§15.3)
const TRACKING_PARAM_PREFIXES = ['utm_'];
const TRACKING_PARAMS = new Set([
  'gclid',
  'fbclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref',
  'referrer',
  'source',
  'src',
  'gh_src',
  'lever-source',
  'lever-origin',
  'trk',
]);

// Identity-bearing params strictly preserved (§15.3)
export const IDENTITY_PARAMS = new Set([
  'gh_jid',
  'jobid',
  'job_id',
  'id',
  'req',
  'reqid',
  'requisitionid',
  'pid',
  'jobreqid',
]);

export function canonicalizeUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  parsed.protocol = parsed.protocol.toLowerCase();
  parsed.hostname = parsed.hostname.toLowerCase();
  parsed.hash = '';

  if (
    (parsed.protocol === 'https:' && parsed.port === '443') ||
    (parsed.protocol === 'http:' && parsed.port === '80')
  ) {
    parsed.port = '';
  }

  const kept: Array<[string, string]> = [];
  for (const [k, v] of parsed.searchParams.entries()) {
    const kl = k.toLowerCase();
    const isIdentity = IDENTITY_PARAMS.has(kl);
    const isTracking =
      !isIdentity &&
      (TRACKING_PARAMS.has(kl) || TRACKING_PARAM_PREFIXES.some((p) => kl.startsWith(p)));
    if (!isTracking) {
      kept.push([k, v]);
    }
  }

  kept.sort((a, b) => {
    if (a[0] !== b[0]) return a[0].localeCompare(b[0]);
    return a[1].localeCompare(b[1]);
  });

  parsed.search = '';
  for (const [k, v] of kept) {
    parsed.searchParams.append(k, v);
  }

  return parsed.toString();
}

export function redactUrlForLogs(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.username = '';
    u.password = '';
    for (const key of Array.from(u.searchParams.keys())) {
      if (/(token|key|secret|auth|password|email|sig|session)/i.test(key)) {
        u.searchParams.set(key, '[REDACTED]');
      }
    }
    return u.toString();
  } catch {
    return '[INVALID_URL]';
  }
}

export interface SsrfValidationResult {
  allowed: boolean;
  reason?: string;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (lower === '::1' || lower === '::' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  const mapped = lower.startsWith('::ffff:') ? lower.slice(7) : lower;
  const parts = mapped.split('.').map((n) => Number(n));
  if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // unspecified, RFC1918, loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
  }
  return false;
}

export function validateOutboundUrl(rawUrl: string): SsrfValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { allowed: false, reason: 'Malformed URL' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { allowed: false, reason: `Disallowed scheme: ${parsed.protocol}` };
  }

  if (parsed.username || parsed.password) {
    return { allowed: false, reason: 'URL userinfo is forbidden (§13.5)' };
  }

  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    return { allowed: false, reason: `Disallowed port: ${parsed.port}` };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { allowed: false, reason: `Blocked internal hostname: ${host}` };
  }

  if (isPrivateOrReservedIp(host)) {
    return { allowed: false, reason: `Blocked private/loopback/metadata IP: ${host}` };
  }

  return { allowed: true };
}

export function computeIdentityKey(params: {
  atsFamily: string;
  tenant?: string | null;
  nativeId?: string | null;
  company: string;
  requisitionId?: string | null;
  canonicalUrl: string;
  titleNormalized: string;
  primaryLocation?: string | null;
}): { key: string; kind: 'native' | 'requisition' | 'canonical_url' | 'fingerprint_v1' } {
  if (params.nativeId && params.nativeId.trim()) {
    const t = (params.tenant || params.company).toLowerCase().replace(/\s+/g, '-');
    return {
      key: `native:${params.atsFamily.toLowerCase()}:${t}:${params.nativeId.trim()}`,
      kind: 'native',
    };
  }
  if (params.requisitionId && params.requisitionId.trim()) {
    const c = params.company.toLowerCase().replace(/\s+/g, '-');
    return {
      key: `req:${c}:${params.requisitionId.trim()}`,
      kind: 'requisition',
    };
  }
  if (params.canonicalUrl) {
    return {
      key: `url:${params.canonicalUrl}`,
      kind: 'canonical_url',
    };
  }
  const fp = createHash('sha256')
    .update(`${params.company.toLowerCase()}|${params.titleNormalized}|${(params.primaryLocation || '').toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
  return {
    key: `fp1:${fp}`,
    kind: 'fingerprint_v1',
  };
}

export type HttpOutcomeClass =
  | 'SUCCESS_WITH_JOBS'
  | 'LEGITIMATE_ZERO'
  | 'SUSPICIOUS_ZERO'
  | 'EMPTY_200'
  | 'INVALID_SCHEMA'
  | 'CHALLENGE'
  | 'LOGIN_REQUIRED'
  | 'CONSENT_WALL'
  | 'SOFT_404'
  | 'CLIENT_SHELL'
  | 'UNSAFE_REDIRECT'
  | 'HTTP_403'
  | 'HTTP_404'
  | 'HTTP_410'
  | 'HTTP_429'
  | 'HTTP_5XX'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'OVERSIZED'
  | 'SSRF_BLOCKED';

export function classifyHttpResponse(params: {
  status: number;
  bodyText: string;
  contentType?: string;
  parsedJobCount?: number | null;
  previousSuccessJobCounts?: number[];
  schemaValid?: boolean;
}): HttpOutcomeClass {
  const { status, bodyText, parsedJobCount, previousSuccessJobCounts = [], schemaValid } = params;

  if (status === 429) return 'HTTP_429';
  if (status === 403) return 'HTTP_403';
  if (status === 404) return 'HTTP_404';
  if (status === 410) return 'HTTP_410';
  if (status >= 500) return 'HTTP_5XX';

  if (status >= 200 && status < 300) {
    const trimmed = (bodyText || '').trim();
    if (!trimmed) return 'EMPTY_200';

    if (/(cf-browser-verification|captcha|verify you are human|attention required! \| cloudflare)/i.test(trimmed)) {
      return 'CHALLENGE';
    }
    if (/(sign in to continue|please log in to view|account login required)/i.test(trimmed) && trimmed.length < 25000) {
      return 'LOGIN_REQUIRED';
    }
    if (/(accept all cookies to proceed|cookie consent required)/i.test(trimmed) && trimmed.length < 15000) {
      return 'CONSENT_WALL';
    }
    if (/(job (is )?no longer available|position has been filled|page not found|404 not found)/i.test(trimmed) && !schemaValid) {
      return 'SOFT_404';
    }
    if (schemaValid === false) return 'INVALID_SCHEMA';

    if (typeof parsedJobCount === 'number') {
      if (parsedJobCount > 0) return 'SUCCESS_WITH_JOBS';
      const hadHistory = previousSuccessJobCounts.length >= 3 && previousSuccessJobCounts.slice(0, 3).every((c) => c > 0);
      return hadHistory ? 'SUSPICIOUS_ZERO' : 'LEGITIMATE_ZERO';
    }

    if (/<div id="(root|app|__next)"><\/div>/i.test(trimmed) && trimmed.length < 4000) {
      return 'CLIENT_SHELL';
    }
    return 'SUCCESS_WITH_JOBS';
  }

  return 'NETWORK_ERROR';
}

export interface RetryAfterParsed {
  raw: string | null;
  kind: 'seconds' | 'http_date' | 'absent' | 'invalid';
  ms: number | null;
}

export function parseRetryAfter(headerValue: string | null | undefined, nowMs = Date.now()): RetryAfterParsed {
  if (!headerValue || !headerValue.trim()) {
    return { raw: null, kind: 'absent', ms: null };
  }
  const raw = headerValue.trim();
  if (/^\d+$/.test(raw)) {
    const secs = parseInt(raw, 10);
    return { raw, kind: 'seconds', ms: Math.max(0, secs * 1000) };
  }
  const parsedDate = Date.parse(raw);
  if (!Number.isNaN(parsedDate)) {
    const diff = parsedDate - nowMs;
    return { raw, kind: 'http_date', ms: Math.max(0, diff) };
  }
  return { raw, kind: 'invalid', ms: null };
}

export function computeBackoffDelayMs(params: {
  attemptNo: number;
  retryAfterMs: number | null;
  policyFloorMs?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  randomFn?: () => number;
}): { computedDelayMs: number; jitterMs: number } {
  const policyFloorMs = params.policyFloorMs ?? 5000;
  const baseDelayMs = params.baseDelayMs ?? 5000;
  const maxDelayMs = params.maxDelayMs ?? 300_000;
  const rand = params.randomFn ?? Math.random;

  const expCap = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, Math.max(0, params.attemptNo - 1)));
  const jitterMs = Math.round(rand() * expCap);
  const serverMs = params.retryAfterMs ?? 0;
  const computedDelayMs = Math.min(maxDelayMs, Math.max(serverMs, policyFloorMs, jitterMs));
  return { computedDelayMs, jitterMs };
}

const MANUAL_ONLY_DOMAINS = [
  'linkedin.com',
  'indeed.com',
  'glassdoor.com',
  'joinhandshake.com',
  'handshake.com',
  'ziprecruiter.com',
  'dice.com',
  'monster.com',
  'wellfound.com',
  'builtin.com',
  'builtinseattle.com',
  'levels.fyi',
];

export function isManualOnlyHost(host: string): boolean {
  const clean = host.toLowerCase().replace(/^www\./, '');
  return MANUAL_ONLY_DOMAINS.some((d) => clean === d || clean.endsWith(`.${d}`));
}

