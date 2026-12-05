import axios, { AxiosResponse } from 'axios';
import {
  classifyHttpResponse,
  computeBackoffDelayMs,
  HttpOutcomeClass,
  parseRetryAfter,
  redactUrlForLogs,
  validateOutboundUrl,
} from './dedupe';

export interface RawFetchedJob {
  nativeId: string | null;
  requisitionId: string | null;
  company: string;
  title: string;
  locations: string[];
  detailUrl: string;
  applyUrl: string | null;
  descriptionText: string;
  rawEmploymentType: string | null;
  rawCompensation: string | null;
  postedAt: Date | null;
  postedAtRaw: string | null;
  postedAtSource: string | null;
  postedAtConfidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'MISSING';
  closingAt: Date | null;
  atsFamily: string;
  sourceHost: string;
}

export interface RateLimitCapture {
  httpStatus: number;
  retryAfterRaw: string | null;
  retryAfterKind: 'seconds' | 'http_date' | 'absent' | 'invalid';
  retryAfterMs: number | null;
  policyFloorMs: number;
  computedDelayMs: number;
  jitterMs: number;
  scheduledRetryAt: Date;
}

export interface AdapterFetchResult {
  ok: boolean;
  outcomeClass: HttpOutcomeClass;
  httpStatus: number | null;
  durationMs: number;
  bytesDecoded: number;
  contentType: string | null;
  requestUrlRedacted: string;
  finalUrlRedacted: string | null;
  jobs: RawFetchedJob[];
  errorSafe: string | null;
  retryable: boolean;
  rateLimit: RateLimitCapture | null;
}

const USER_AGENT =
  'PugetSoundCareerRadar/3.0 (+mailto:Mohammed.albatayneh@gmail.com; personal-early-career-discovery)';

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseIsoDateSafe(raw: string | number | null | undefined): {
  date: Date | null;
  rawStr: string | null;
} {
  if (raw === null || raw === undefined || raw === '') {
    return { date: null, rawStr: null };
  }
  const rawStr = String(raw);
  const dt = typeof raw === 'number' ? new Date(raw) : new Date(rawStr);
  if (Number.isNaN(dt.getTime())) {
    return { date: null, rawStr };
  }
  return { date: dt, rawStr };
}

export async function governedGet(url: string, timeoutMs = 10000): Promise<{
  response: AxiosResponse<string> | null;
  durationMs: number;
  outcomeClass: HttpOutcomeClass;
  httpStatus: number | null;
  bytesDecoded: number;
  contentType: string | null;
  requestUrlRedacted: string;
  finalUrlRedacted: string | null;
  errorSafe: string | null;
  retryable: boolean;
  rateLimit: RateLimitCapture | null;
}> {
  const started = Date.now();
  const requestUrlRedacted = redactUrlForLogs(url);

  const ssrf = validateOutboundUrl(url);
  if (!ssrf.allowed) {
    return {
      response: null,
      durationMs: Date.now() - started,
      outcomeClass: 'SSRF_BLOCKED',
      httpStatus: null,
      bytesDecoded: 0,
      contentType: null,
      requestUrlRedacted,
      finalUrlRedacted: null,
      errorSafe: `Blocked outbound URL: ${ssrf.reason}`,
      retryable: false,
      rateLimit: null,
    };
  }

  try {
    const resp = await axios.get<string>(url, {
      adapter: 'http',
      timeout: timeoutMs,
      maxRedirects: 3,
      maxContentLength: 10 * 1024 * 1024,
      maxBodyLength: 10 * 1024 * 1024,
      responseType: 'text',
      validateStatus: () => true,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
      },
    });

    const durationMs = Date.now() - started;
    const bodyText = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data ?? '');
    const bytesDecoded = Buffer.byteLength(bodyText, 'utf8');
    const contentType = String(resp.headers['content-type'] ?? '');
    const finalUrl =
      (resp.request as { res?: { responseUrl?: string } } | undefined)?.res?.responseUrl || url;
    const finalUrlRedacted = redactUrlForLogs(finalUrl);

    if (finalUrl !== url) {
      const redirectCheck = validateOutboundUrl(finalUrl);
      if (!redirectCheck.allowed) {
        return {
          response: null,
          durationMs,
          outcomeClass: 'UNSAFE_REDIRECT',
          httpStatus: resp.status,
          bytesDecoded: 0,
          contentType,
          requestUrlRedacted,
          finalUrlRedacted,
          errorSafe: `Blocked redirect target: ${redirectCheck.reason}`,
          retryable: false,
          rateLimit: null,
        };
      }
    }

    const classification = classifyHttpResponse({
      status: resp.status,
      contentType,
      bodyText,
    });

    let rateLimit: RateLimitCapture | null = null;
    if (classification === 'HTTP_429' || resp.status === 429) {
      const rawRa = resp.headers['retry-after'] ? String(resp.headers['retry-after']) : null;
      const parsedRa = parseRetryAfter(rawRa, Date.now());
      const computed = computeBackoffDelayMs({
        attemptNo: 1,
        retryAfterMs: parsedRa.ms,
        policyFloorMs: 5000,
      });
      rateLimit = {
        httpStatus: resp.status,
        retryAfterRaw: rawRa,
        retryAfterKind: parsedRa.kind,
        retryAfterMs: parsedRa.ms,
        policyFloorMs: 5000,
        computedDelayMs: computed.computedDelayMs,
        jitterMs: computed.jitterMs,
        scheduledRetryAt: new Date(Date.now() + computed.computedDelayMs),
      };
    }

    const retryable =
      classification === 'HTTP_429' ||
      classification === 'HTTP_5XX' ||
      classification === 'TIMEOUT' ||
      classification === 'CHALLENGE' ||
      classification === 'EMPTY_200';

    return {
      response: resp,
      durationMs,
      outcomeClass: classification,
      httpStatus: resp.status,
      bytesDecoded,
      contentType,
      requestUrlRedacted,
      finalUrlRedacted,
      errorSafe:
        classification === 'SUCCESS_WITH_JOBS' || classification === 'LEGITIMATE_ZERO'
          ? null
          : `HTTP ${resp.status} classified as ${classification}`,
      retryable,
      rateLimit,
    };
  } catch (err: unknown) {
    const durationMs = Date.now() - started;
    const msg = err instanceof Error ? err.message : 'Network error';
    const isTimeout = /timeout|ECONNABORTED/i.test(msg);
    const outcomeClass: HttpOutcomeClass = isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR';
    return {
      response: null,
      durationMs,
      outcomeClass,
      httpStatus: null,
      bytesDecoded: 0,
      contentType: null,
      requestUrlRedacted,
      finalUrlRedacted: null,
      errorSafe: msg.slice(0, 220),
      retryable: true,
      rateLimit: null,
    };
  }
}

export async function fetchPublicAtsBoard(params: {
  atsFamily: string;
  tenant: string;
  companyName: string;
  endpointTemplate: string;
  sourceHost: string;
}): Promise<AdapterFetchResult> {
  const res = await governedGet(params.endpointTemplate, 9000);
  if (!res.response || (res.outcomeClass !== 'SUCCESS_WITH_JOBS' && res.outcomeClass !== 'LEGITIMATE_ZERO')) {
    return {
      ok: false,
      outcomeClass: res.outcomeClass,
      httpStatus: res.httpStatus,
      durationMs: res.durationMs,
      bytesDecoded: res.bytesDecoded,
      contentType: res.contentType,
      requestUrlRedacted: res.requestUrlRedacted,
      finalUrlRedacted: res.finalUrlRedacted,
      jobs: [],
      errorSafe: res.errorSafe,
      retryable: res.retryable,
      rateLimit: res.rateLimit,
    };
  }

  let parsed: unknown;
  try {
    parsed =
      typeof res.response.data === 'string'
        ? JSON.parse(res.response.data)
        : res.response.data;
  } catch {
    return {
      ok: false,
      outcomeClass: 'INVALID_SCHEMA',
      httpStatus: res.httpStatus,
      durationMs: res.durationMs,
      bytesDecoded: res.bytesDecoded,
      contentType: res.contentType,
      requestUrlRedacted: res.requestUrlRedacted,
      finalUrlRedacted: res.finalUrlRedacted,
      jobs: [],
      errorSafe: 'Invalid JSON payload from ATS endpoint',
      retryable: false,
      rateLimit: null,
    };
  }

  const jobs: RawFetchedJob[] = [];

  if (params.atsFamily === 'greenhouse') {
    const data = parsed as { jobs?: Array<Record<string, unknown>> };
    const list = Array.isArray(data?.jobs) ? data.jobs : [];
    for (const item of list) {
      const locObj = item.location as { name?: string } | undefined;
      const offices = Array.isArray(item.offices)
        ? (item.offices as Array<{ name?: string; location?: string }>)
            .map((o) => o.location || o.name || '')
            .filter(Boolean)
        : [];
      const locations = [locObj?.name, ...offices].filter((v): v is string => Boolean(v));
      const dtInfo = parseIsoDateSafe(
        (item.first_published as string | undefined) ||
          (item.updated_at as string | undefined),
      );
      const detailUrl = String(item.absolute_url || '').trim();
      const title = String(item.title || '').trim();
      if (!detailUrl || !title) continue;

      jobs.push({
        nativeId: item.id !== undefined ? String(item.id) : null,
        requisitionId: item.requisition_id ? String(item.requisition_id) : null,
        company: params.companyName,
        title,
        locations: locations.length > 0 ? Array.from(new Set(locations)) : [],
        detailUrl,
        applyUrl: detailUrl,
        descriptionText: stripHtml(String(item.content || '')).slice(0, 6000),
        rawEmploymentType: null,
        rawCompensation: null,
        postedAt: dtInfo.date,
        postedAtRaw: dtInfo.rawStr,
        postedAtSource: item.first_published
          ? 'greenhouse.first_published'
          : item.updated_at
            ? 'greenhouse.updated_at'
            : null,
        postedAtConfidence: item.first_published
          ? 'HIGH'
          : item.updated_at
            ? 'MEDIUM'
            : 'MISSING',
        closingAt: null,
        atsFamily: 'greenhouse',
        sourceHost: params.sourceHost,
      });
    }
  } else if (params.atsFamily === 'ashby') {
    const data = parsed as { jobs?: Array<Record<string, unknown>> };
    const list = Array.isArray(data?.jobs) ? data.jobs : [];
    for (const item of list) {
      const locs: string[] = [];
      if (typeof item.location === 'string' && item.location.trim()) {
        locs.push(item.location.trim());
      }
      if (Array.isArray(item.secondaryLocations)) {
        for (const sl of item.secondaryLocations as Array<{ location?: string }>) {
          if (sl?.location) locs.push(sl.location);
        }
      }
      if (item.isRemote === true) {
        locs.push('Remote - US');
      }
      const dtInfo = parseIsoDateSafe(item.publishedAt as string | undefined);
      const compObj = item.compensation as { compensationTierSummary?: string } | undefined;
      const detailUrl = String(item.jobUrl || item.applyUrl || '').trim();
      const title = String(item.title || '').trim();
      if (!detailUrl || !title) continue;

      jobs.push({
        nativeId: item.id ? String(item.id) : null,
        requisitionId: null,
        company: params.companyName,
        title,
        locations: Array.from(new Set(locs)),
        detailUrl,
        applyUrl: item.applyUrl ? String(item.applyUrl) : detailUrl,
        descriptionText: stripHtml(
          String(item.descriptionPlain || item.descriptionHtml || ''),
        ).slice(0, 6000),
        rawEmploymentType: item.employmentType ? String(item.employmentType) : null,
        rawCompensation: compObj?.compensationTierSummary || null,
        postedAt: dtInfo.date,
        postedAtRaw: dtInfo.rawStr,
        postedAtSource: item.publishedAt ? 'ashby.publishedAt' : null,
        postedAtConfidence: dtInfo.date ? 'HIGH' : 'MISSING',
        closingAt: null,
        atsFamily: 'ashby',
        sourceHost: params.sourceHost,
      });
    }
  } else if (params.atsFamily === 'lever') {
    const list = Array.isArray(parsed) ? (parsed as Array<Record<string, unknown>>) : [];
    for (const item of list) {
      const categories = (item.categories ?? {}) as {
        location?: string;
        allLocations?: string[];
        commitment?: string;
      };
      const locs: string[] = [];
      if (categories.location) locs.push(categories.location);
      if (Array.isArray(categories.allLocations)) {
        locs.push(...categories.allLocations.filter(Boolean));
      }
      const workplace = typeof item.workplaceType === 'string' ? item.workplaceType : '';
      if (workplace && /remote|hybrid|onsite/i.test(workplace)) {
        locs.push(workplace);
      }
      const dtInfo = parseIsoDateSafe(item.createdAt as number | undefined);
      const detailUrl = String(item.hostedUrl || '').trim();
      const title = String(item.text || '').trim();
      if (!detailUrl || !title) continue;

      jobs.push({
        nativeId: item.id ? String(item.id) : null,
        requisitionId: null,
        company: params.companyName,
        title,
        locations: Array.from(new Set(locs)),
        detailUrl,
        applyUrl: item.applyUrl ? String(item.applyUrl) : detailUrl,
        descriptionText: stripHtml(
          String(item.descriptionPlain || item.description || ''),
        ).slice(0, 6000),
        rawEmploymentType: categories.commitment || null,
        rawCompensation: null,
        postedAt: dtInfo.date,
        postedAtRaw: dtInfo.rawStr,
        postedAtSource: item.createdAt ? 'lever.createdAt' : null,
        postedAtConfidence: dtInfo.date ? 'HIGH' : 'MISSING',
        closingAt: null,
        atsFamily: 'lever',
        sourceHost: params.sourceHost,
      });
    }
  } else if (params.atsFamily === 'smartrecruiters') {
    const data = parsed as { content?: Array<Record<string, unknown>> };
    const list = Array.isArray(data?.content) ? data.content : [];
    for (const item of list) {
      const loc = (item.location ?? {}) as { city?: string; region?: string; country?: string; remote?: boolean };
      const locStr = [loc.city, loc.region, loc.country].filter(Boolean).join(', ');
      const locs = [locStr, loc.remote ? 'Remote' : ''].filter(Boolean);
      const dtInfo = parseIsoDateSafe(item.releasedDate as string | undefined);
      const idStr = item.id ? String(item.id) : null;
      const detailUrl = idStr
        ? `https://jobs.smartrecruiters.com/${params.tenant}/${idStr}`
        : '';
      const title = String(item.name || '').trim();
      if (!detailUrl || !title) continue;

      jobs.push({
        nativeId: idStr,
        requisitionId: item.refNumber ? String(item.refNumber) : null,
        company: params.companyName,
        title,
        locations: locs,
        detailUrl,
        applyUrl: detailUrl,
        descriptionText: '',
        rawEmploymentType: (item.typeOfEmployment as { label?: string } | undefined)?.label || null,
        rawCompensation: null,
        postedAt: dtInfo.date,
        postedAtRaw: dtInfo.rawStr,
        postedAtSource: item.releasedDate ? 'smartrecruiters.releasedDate' : null,
        postedAtConfidence: dtInfo.date ? 'HIGH' : 'MISSING',
        closingAt: null,
        atsFamily: 'smartrecruiters',
        sourceHost: params.sourceHost,
      });
    }
  }

  return {
    ok: true,
    outcomeClass: jobs.length === 0 ? 'LEGITIMATE_ZERO' : 'SUCCESS_WITH_JOBS',
    httpStatus: res.httpStatus,
    durationMs: res.durationMs,
    bytesDecoded: res.bytesDecoded,
    contentType: res.contentType,
    requestUrlRedacted: res.requestUrlRedacted,
    finalUrlRedacted: res.finalUrlRedacted,
    jobs,
    errorSafe: null,
    retryable: false,
    rateLimit: null,
  };
}

/**
 * Extracts JobPosting schema.org JSON-LD or HTML title/meta from a single employer URL.
 * Enforces SSRF protection via validateOutboundUrl before fetching.
 */
export async function extractJobFromSingleUrl(url: string): Promise<{
  ok: boolean;
  errorSafe?: string;
  extracted?: {
    title: string;
    company: string;
    locations: string[];
    descriptionText: string;
    postedAt: Date | null;
    postedAtRaw: string | null;
    postedAtConfidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'MISSING';
    rawCompensation: string | null;
    rawEmploymentType: string | null;
    finalUrl: string;
  };
}> {
  const ssrf = validateOutboundUrl(url);
  if (!ssrf.allowed) {
    return { ok: false, errorSafe: ssrf.reason };
  }

  try {
    const resp = await axios.get<string>(url, {
      adapter: 'http',
      timeout: 9000,
      maxRedirects: 3,
      maxContentLength: 5 * 1024 * 1024,
      maxBodyLength: 5 * 1024 * 1024,
      responseType: 'text',
      validateStatus: () => true,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/json;q=0.9',
      },
    });

    if (resp.status >= 400) {
      return { ok: false, errorSafe: `Target page returned HTTP ${resp.status}` };
    }

    const html = typeof resp.data === 'string' ? resp.data : '';
    const finalUrl =
      (resp.request as { res?: { responseUrl?: string } } | undefined)?.res?.responseUrl || url;
    const finalCheck = validateOutboundUrl(finalUrl);
    if (!finalCheck.allowed) {
      return { ok: false, errorSafe: `Blocked redirect: ${finalCheck.reason}` };
    }

    // Attempt schema.org JobPosting JSON-LD extraction
    const ldScripts = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    for (const match of ldScripts) {
      try {
        const parsed = JSON.parse(match[1].trim());
        const candidates = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.['@graph'])
            ? parsed['@graph']
            : [parsed];
        for (const node of candidates) {
          if (node && (node['@type'] === 'JobPosting' || (Array.isArray(node['@type']) && node['@type'].includes('JobPosting')))) {
            const title = String(node.title || '').trim();
            const company = String(node.hiringOrganization?.name || new URL(finalUrl).hostname).trim();
            const locs: string[] = [];
            const rawLocs = Array.isArray(node.jobLocation) ? node.jobLocation : node.jobLocation ? [node.jobLocation] : [];
            for (const l of rawLocs) {
              const addr = l?.address;
              if (addr) {
                const s = [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean).join(', ');
                if (s) locs.push(s);
              }
            }
            if (node.jobLocationType === 'TELECOMMUTE') locs.push('Remote');
            const dt = parseIsoDateSafe(node.datePosted);
            return {
              ok: true,
              extracted: {
                title: title || 'Untitled Role',
                company,
                locations: locs,
                descriptionText: stripHtml(String(node.description || '')).slice(0, 6000),
                postedAt: dt.date,
                postedAtRaw: dt.rawStr,
                postedAtConfidence: dt.date ? 'HIGH' : 'MISSING',
                rawCompensation: node.baseSalary?.value?.minValue
                  ? `$${node.baseSalary.value.minValue} - $${node.baseSalary.value.maxValue ?? node.baseSalary.value.minValue}`
                  : null,
                rawEmploymentType: node.employmentType ? String(node.employmentType) : null,
                finalUrl,
              },
            };
          }
        }
      } catch {
        // continue to next script
      }
    }

    // Fallback to <title> and meta description
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const metaDescMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    const parsedHost = new URL(finalUrl).hostname.replace(/^www\./, '');
    return {
      ok: true,
      extracted: {
        title: titleMatch ? stripHtml(titleMatch[1]).slice(0, 180) : 'Untitled Role',
        company: parsedHost.split('.')[0] || parsedHost,
        locations: [],
        descriptionText: metaDescMatch ? stripHtml(metaDescMatch[1]) : stripHtml(html).slice(0, 1800),
        postedAt: null,
        postedAtRaw: null,
        postedAtConfidence: 'MISSING',
        rawCompensation: null,
        rawEmploymentType: null,
        finalUrl,
      },
    };
  } catch (err: unknown) {
    return {
      ok: false,
      errorSafe: err instanceof Error ? err.message.slice(0, 180) : 'Failed to fetch URL',
    };
  }
}
