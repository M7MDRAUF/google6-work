import {
  OWNER_TITLES_RAW_LINES,
  OWNER_SOURCES_RAW_LINES,
  V2_TITLE_CANDIDATES,
  VERIFIED_PUBLIC_ATS_BOARDS,
} from './owner-corpus-raw';

export type TitleDecision = 'MATCH' | 'MATCH_E' | 'REVIEW' | 'ADJ' | 'INTERN' | 'EXCLUDE';

export interface ParsedOwnerTitleVariant {
  id: string;
  lineNo: number;
  textRaw: string;
  textNormalized: string;
  family: string;
  expectedDecision: TitleDecision;
  annotation?: string;
}

export interface OwnerTitleCorpusSummary {
  totalLines: number;
  headings: number;
  titleLines: number;
  variantsCount: number;
  labels: number;
  searchExpressions: number;
  blanks: number;
  annotationsCount: number;
  variants: ParsedOwnerTitleVariant[];
  searchStrings: Array<{ lineNo: number; text: string }>;
}

export interface ParsedOwnerSourceLine {
  sourceKey: string;
  lineNo: number;
  rawValue: string;
  host: string;
  patternKind: 'exact' | 'wildcard' | 'path';
  atsFamily: string;
  disposition:
    | 'enabled'
    | 'pending_probe'
    | 'pending_key'
    | 'manual'
    | 'disabled'
    | 'duplicate'
    | 'typo'
    | 'generic'
    | 'family'
    | 'unsupported'
    | 'quarantined';
  dispositionReason: string;
  duplicateOf?: string;
}

export interface OwnerSourceCorpusSummary {
  totalLines: number;
  uniqueHosts: number;
  duplicateOccurrences: number;
  duplicatedHostsCount: number;
  wildcardsCount: number;
  wwwApexPairsCount: number;
  typoPairs: Array<{ typoLine: number; typoHost: string; canonicalLine: number; canonicalHost: string }>;
  familyCounts: Record<string, number>;
  lines: ParsedOwnerSourceLine[];
}

export function normalizeTitleForKey(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const HEADING_LINES = new Set([1, 16, 33, 46, 55, 73, 89]);
const LABEL_LINES = new Set([91, 95, 99, 103]);
const SEARCH_LINES = new Set([93, 97, 101, 105]);

const MATCH_E_OWNER_LINES = new Set([51, 52, 53, 54, 64, 75, 78, 79, 80, 81]);

function inferOwnerGroup(lineNo: number): string {
  if (lineNo <= 15) return 'New Grad';
  if (lineNo <= 32) return 'University / Early Career';
  if (lineNo <= 45) return 'Level-Based';
  if (lineNo <= 54) return 'Junior / Associate';
  if (lineNo <= 72) return 'Full-Stack';
  return 'Related Engineering';
}

export function parseOwnerTitleCorpus(): OwnerTitleCorpusSummary {
  let headings = 0;
  let titleLines = 0;
  let labels = 0;
  let searchExpressions = 0;
  let blanks = 0;
  let annotationsCount = 0;

  const variants: ParsedOwnerTitleVariant[] = [];
  const searchStrings: Array<{ lineNo: number; text: string }> = [];

  OWNER_TITLES_RAW_LINES.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const trimmed = raw.trim();
    if (!trimmed) {
      blanks++;
      return;
    }
    if (HEADING_LINES.has(lineNo)) {
      headings++;
      return;
    }
    if (LABEL_LINES.has(lineNo)) {
      labels++;
      return;
    }
    if (SEARCH_LINES.has(lineNo)) {
      searchExpressions++;
      searchStrings.push({ lineNo, text: trimmed });
      return;
    }

    titleLines++;
    let cleanText = trimmed;
    let annotation: string | undefined;

    if (lineNo === 3) {
      const m = trimmed.match(/^(.*?)\s*(\(en dash;.*\))$/);
      if (m) {
        cleanText = m[1].trim();
        annotation = m[2].trim();
        annotationsCount++;
      }
    } else if (lineNo === 70) {
      const m = trimmed.match(/^(.*?),\s*(written as one word)$/);
      if (m) {
        cleanText = m[1].trim();
        annotation = m[2].trim();
        annotationsCount++;
      }
    } else if (lineNo === 79) {
      const m = trimmed.match(/^(.*?)\s*(\(common at banks\))$/);
      if (m) {
        cleanText = m[1].trim();
        annotation = m[2].trim();
        annotationsCount++;
      }
    }

    const family = inferOwnerGroup(lineNo);
    const expectedDecision: TitleDecision = MATCH_E_OWNER_LINES.has(lineNo) ? 'MATCH_E' : 'MATCH';
    const padded = String(lineNo).padStart(3, '0');

    // Expand slash variants outside parentheses: L039 (3), L043 (2), L084 (2)
    if (lineNo === 39) {
      ['SDE I', 'SDE 1', 'SDE-1'].forEach((v, i) => {
        const suffix = String.fromCharCode(97 + i);
        variants.push({
          id: `OWN-L${padded}${suffix}`,
          lineNo,
          textRaw: v,
          textNormalized: normalizeTitleForKey(v),
          family,
          expectedDecision,
        });
      });
    } else if (lineNo === 43) {
      ['Member of Technical Staff I', 'MTS 1'].forEach((v, i) => {
        const suffix = String.fromCharCode(97 + i);
        variants.push({
          id: `OWN-L${padded}${suffix}`,
          lineNo,
          textRaw: v,
          textNormalized: normalizeTitleForKey(v),
          family,
          expectedDecision,
        });
      });
    } else if (lineNo === 84) {
      ['Software Engineer Apprentice', 'Software Engineer Residency'].forEach((v, i) => {
        const suffix = String.fromCharCode(97 + i);
        variants.push({
          id: `OWN-L${padded}${suffix}`,
          lineNo,
          textRaw: v,
          textNormalized: normalizeTitleForKey(v),
          family,
          expectedDecision,
        });
      });
    } else {
      variants.push({
        id: `OWN-L${padded}`,
        lineNo,
        textRaw: cleanText,
        textNormalized: normalizeTitleForKey(cleanText),
        family,
        expectedDecision,
        annotation,
      });
    }
  });

  return {
    totalLines: OWNER_TITLES_RAW_LINES.length,
    headings,
    titleLines,
    variantsCount: variants.length,
    labels,
    searchExpressions,
    blanks,
    annotationsCount,
    variants,
    searchStrings,
  };
}

export function detectAtsFamily(host: string): string {
  const h = host.toLowerCase();
  if (h.includes('myworkdayjobs.com') || h.includes('myworkdaysite.com')) return 'workday';
  if (h.includes('greenhouse.io')) return 'greenhouse';
  if (h.includes('lever.co')) return 'lever';
  if (h.includes('ashbyhq.com')) return 'ashby';
  if (h.includes('smartrecruiters.com')) return 'smartrecruiters';
  if (h.includes('icims.com')) return 'icims';
  if (h.includes('oraclecloud.com')) return 'oracle_recruiting';
  if (h.includes('eightfold.ai') || h === 'apply.careers.microsoft.com') return 'eightfold';
  if (h.includes('taleo.net')) return 'taleo';
  if (h.includes('applytojob.com')) return 'jazzhr';
  if (h.includes('bamboohr.com')) return 'bamboohr';
  if (h.includes('governmentjobs.com')) return 'neogov';
  if (h.includes('jibeapply.com')) return 'jibe';
  if (h.includes('breezy.hr')) return 'breezy';
  if (h.includes('recruitee.com')) return 'recruitee';
  if (h.includes('pinpointhq.com')) return 'pinpoint';
  if (h.includes('avature.net')) return 'avature';
  if (h.includes('teamtailor.com')) return 'teamtailor';
  if (h.includes('workable.com')) return 'workable';
  if (h.includes('paylocity.com')) return 'paylocity';
  if (h.includes('brassring.com')) return 'brassring';
  if (h.includes('ultipro.com')) return 'ukg_ultipro';
  if (h.includes('dayforcehcm.com')) return 'dayforce';
  if (h.includes('dover.com')) return 'dover';
  if (h.includes('rippling.com')) return 'rippling';
  if (h.includes('jobvite.com')) return 'jobvite';
  if (h.includes('jobs2web.com')) return 'successfactors';
  if (h.includes('hrmdirect.com')) return 'hrmdirect';
  if (h.includes('careerpuck.com')) return 'careerpuck';
  if (h.includes('yello.co')) return 'yello';
  if (h.includes('recsolu.com')) return 'recsolu';
  if (h.includes('my.site.com')) return 'salesforce_experience';
  if (h === 'raw.githubusercontent.com') return 'github_raw';
  if (h === 'jobright.ai' || h === 'wellfound.com') return 'aggregator_marketplace';
  return 'employer_custom';
}

const BARE_FAMILY_HOSTS = new Set([
  'myworkdayjobs.com',
  'boards-api.greenhouse.io',
  'api.ashbyhq.com',
  'api.lever.co',
  'job-boards.greenhouse.io',
  'job-boards.eu.greenhouse.io',
  'jobs.ashbyhq.com',
  'jobs.lever.co',
  'jobs.eu.lever.co',
  'boards.greenhouse.io',
  'jobs.smartrecruiters.com',
  'api.smartrecruiters.com',
  'wd1.myworkdaysite.com',
  'wd3.myworkdaysite.com',
  'wd5.myworkdaysite.com',
  'www.governmentjobs.com',
  'ats.rippling.com',
  'jobs.jobvite.com',
]);

const MANUAL_ONLY_HOSTS = new Set([
  'jobright.ai',
  'wellfound.com',
  'www.metacareers.com',
  'www.tesla.com',
]);

const GENERIC_HOSTS = new Set(['www.google.com', 'raw.githubusercontent.com']);

export function parseOwnerSourceCorpus(): OwnerSourceCorpusSummary {
  const firstSeenByHost = new Map<string, { lineNo: number; sourceKey: string }>();
  const hostCounts = new Map<string, number>();
  const uniqueHostSet = new Set<string>();
  const familyCounts: Record<string, number> = {};
  let wildcardsCount = 0;

  OWNER_SOURCES_RAW_LINES.forEach((raw) => {
    const h = raw.trim().toLowerCase();
    hostCounts.set(h, (hostCounts.get(h) ?? 0) + 1);
    if (!uniqueHostSet.has(h)) {
      uniqueHostSet.add(h);
      if (h.startsWith('*.')) wildcardsCount++;
      const fam = detectAtsFamily(h);
      familyCounts[fam] = (familyCounts[fam] ?? 0) + 1;
    }
  });

  let wwwApexPairsCount = 0;
  for (const h of uniqueHostSet) {
    if (h.startsWith('www.')) {
      const apex = h.slice(4);
      if (uniqueHostSet.has(apex)) {
        wwwApexPairsCount++;
      }
    }
  }

  let duplicateOccurrences = 0;
  let duplicatedHostsCount = 0;
  for (const [, cnt] of hostCounts.entries()) {
    if (cnt > 1) {
      duplicatedHostsCount++;
      duplicateOccurrences += cnt - 1;
    }
  }

  const lines: ParsedOwnerSourceLine[] = OWNER_SOURCES_RAW_LINES.map((raw, idx) => {
    const lineNo = idx + 1;
    const host = raw.trim().toLowerCase();
    const sourceKey = `SRC-OWN-L${String(lineNo).padStart(3, '0')}`;
    const atsFamily = detectAtsFamily(host);
    const isWildcard = host.startsWith('*.');
    const patternKind = isWildcard ? 'wildcard' : 'exact';

    const existing = firstSeenByHost.get(host);
    if (existing) {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind,
        atsFamily,
        disposition: 'duplicate',
        dispositionReason: `Exact duplicate of ${existing.sourceKey} (line ${existing.lineNo})`,
        duplicateOf: existing.sourceKey,
      };
    }

    firstSeenByHost.set(host, { lineNo, sourceKey });

    if (host === 'jobs.bitsotoatoms.com') {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind,
        atsFamily,
        disposition: 'typo',
        dispositionReason: 'Confirmed typo of jobs.bitstoatoms.com (SRC-OWN-L309)',
        duplicateOf: 'SRC-OWN-L309',
      };
    }
    if (host === 'bs.com') {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind,
        atsFamily,
        disposition: 'disabled',
        dispositionReason: 'Ambiguous host (OQ-SRC-01); awaiting owner clarification',
      };
    }
    if (host === 'worldscape.ai' || host === 'explore.enercon.com') {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind,
        atsFamily,
        disposition: 'disabled',
        dispositionReason: 'Relevance outside Greater Seattle early-career tech pending owner review',
      };
    }
    if (isWildcard || BARE_FAMILY_HOSTS.has(host)) {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind,
        atsFamily,
        disposition: 'family',
        dispositionReason: 'Platform host/wildcard authorizing derived employer tenant endpoints only',
      };
    }
    if (GENERIC_HOSTS.has(host)) {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind: 'path',
        atsFamily,
        disposition: 'generic',
        dispositionReason:
          host === 'www.google.com'
            ? 'Generic host; allow only /about/careers/applications/ path'
            : 'Generic host; allow only approved repository paths (e.g. SimplifyJobs)',
      };
    }
    if (MANUAL_ONLY_HOSTS.has(host)) {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind,
        atsFamily,
        disposition: 'manual',
        dispositionReason: 'Manual-only per terms/compliance policy (NG-02); never scraped',
      };
    }
    if (host === 'jobs.careers.microsoft.com') {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind,
        atsFamily: 'eightfold',
        disposition: 'duplicate',
        dispositionReason: 'Legacy host superseded by apply.careers.microsoft.com (SRC-OWN-L031, VF-17)',
        duplicateOf: 'SRC-OWN-L031',
      };
    }

    // Check www/apex duplicate if canonical counterpart already seen
    const altHost = host.startsWith('www.') ? host.slice(4) : `www.${host}`;
    const altExisting = firstSeenByHost.get(altHost);
    if (altExisting) {
      return {
        sourceKey,
        lineNo,
        rawValue: raw.trim(),
        host,
        patternKind,
        atsFamily,
        disposition: 'duplicate',
        dispositionReason: `www/apex pair with ${altExisting.sourceKey} (${altHost})`,
        duplicateOf: altExisting.sourceKey,
      };
    }

    return {
      sourceKey,
      lineNo,
      rawValue: raw.trim(),
      host,
      patternKind,
      atsFamily,
      disposition: 'pending_probe',
      dispositionReason: 'Awaiting verified career-page discovery probe (§19.8)',
    };
  });

  return {
    totalLines: OWNER_SOURCES_RAW_LINES.length,
    uniqueHosts: uniqueHostSet.size,
    duplicateOccurrences,
    duplicatedHostsCount,
    wildcardsCount,
    wwwApexPairsCount,
    typoPairs: [
      {
        typoLine: 10,
        typoHost: 'jobs.bitsotoatoms.com',
        canonicalLine: 309,
        canonicalHost: 'jobs.bitstoatoms.com',
      },
    ],
    familyCounts,
    lines,
  };
}

export function getAllCatalogueStats() {
  const titles = parseOwnerTitleCorpus();
  const sources = parseOwnerSourceCorpus();
  return {
    ownerTitleLines: titles.totalLines,
    ownerTitleVariants: titles.variantsCount,
    v2TitleCandidates: V2_TITLE_CANDIDATES.length,
    ownerSourceLines: sources.totalLines,
    ownerUniqueHosts: sources.uniqueHosts,
    ownerDuplicateOccurrences: sources.duplicateOccurrences,
    ownerWildcards: sources.wildcardsCount,
    ownerWwwApexPairs: sources.wwwApexPairsCount,
    verifiedPublicBoards: VERIFIED_PUBLIC_ATS_BOARDS.length,
  };
}
