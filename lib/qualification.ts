import { normalizeTitleForKey, parseOwnerTitleCorpus, TitleDecision } from './corpus';
import { V2_TITLE_CANDIDATES } from './owner-corpus-raw';
import { classifyJobLocations, GeographyClass, GeoPolicyOptions } from './geography';

export interface TitleEvaluation {
  decision: TitleDecision;
  variantId: string | null;
  family: string;
  reasonCodes: string[];
}

export interface ExperienceEvaluation {
  decision: 'EARLY_CAREER' | 'AMBIGUOUS' | 'EXCLUDE_EXPERIENCE' | 'NOT_STATED';
  minYears: number | null;
  maxYears: number | null;
  evidence: string | null;
}

export interface EligibilityFacts {
  citizenship: string;
  clearance: string;
  sponsorship: string;
  workAuthorization: string;
}

export interface CompensationParsed {
  min: number | null;
  max: number | null;
  currency: string | null;
  period: 'hour' | 'day' | 'week' | 'month' | 'year' | null;
  raw: string | null;
  source: string | null;
  payRangeMissing: boolean;
}

export interface FullQualificationResult {
  title: TitleEvaluation;
  experience: ExperienceEvaluation;
  geographyClass: GeographyClass;
  geographyPlace: string | null;
  corridorTags: string[];
  workplaceType: 'onsite' | 'hybrid' | 'remote' | 'unknown';
  employmentType:
    | 'full_time'
    | 'part_time'
    | 'contract'
    | 'contract_to_hire'
    | 'temporary'
    | 'seasonal'
    | 'internship'
    | 'unknown';
  compensation: CompensationParsed;
  eligibilityFacts: EligibilityFacts;
  staffingFlag: boolean;
  staffingEvidence: string | null;
  eligibility: 'MATCH' | 'REVIEW' | 'INTERN' | 'EXCLUDE';
  reasonCodes: string[];
  relevanceScore: number;
  relevanceComponents: {
    title: number;
    geography: number;
    dateConfidence: number;
    experience: number;
    watch: number;
  };
}

// Lazy-built catalogue lookup maps (OWN + V2)
type CatalogueEntry = { id: string; decision: TitleDecision; family: string };
let rawCatalogueMap: Map<string, CatalogueEntry> | null = null;
let catalogueMap: Map<string, CatalogueEntry> | null = null;

function getCatalogueMaps() {
  if (!catalogueMap || !rawCatalogueMap) {
    rawCatalogueMap = new Map();
    catalogueMap = new Map();
    const owner = parseOwnerTitleCorpus();
    for (const v of owner.variants) {
      const entry = {
        id: v.id,
        decision: v.expectedDecision,
        family: v.family,
      };
      const rawKey = v.textRaw.trim().toLowerCase();
      if (!rawCatalogueMap.has(rawKey)) {
        rawCatalogueMap.set(rawKey, entry);
      }
      if (!catalogueMap.has(v.textNormalized)) {
        catalogueMap.set(v.textNormalized, entry);
      }
    }
    for (const v2 of V2_TITLE_CANDIDATES) {
      const entry = {
        id: v2.id,
        decision: v2.decision,
        family: 'V2 Candidate',
      };
      const rawKey = v2.text.trim().toLowerCase();
      const norm = normalizeTitleForKey(v2.text);
      if (!rawCatalogueMap.has(rawKey)) {
        rawCatalogueMap.set(rawKey, entry);
      }
      if (!catalogueMap.has(norm)) {
        catalogueMap.set(norm, entry);
      }
    }
  }
  return { rawCatalogueMap, catalogueMap };
}

const INTERN_RX = /\b(intern|internship|co-?op)\b/i;
const HARD_NEGATIVE_RX =
  /\b(senior|sr\.?|staff|principal|tech lead|team lead|manager|management|director|head of|vp|vice president|chief|distinguished|technical fellow|expert|iii|iv|v|level\s*[3-9]|l[5-9]|e[5-9]|ict[4-9]|gs-?1[1-5]|senior\/specialist)\b/i;
const TITLE_YEARS_NEGATIVE_RX = /\b([3-9]|1[0-9])\+?\s*years?\b/i;
const SOFT_NEGATIVE_RX = /\b(lead|architect)\b/i;

const EARLY_CAREER_MODIFIER_RX =
  /\b(new grad(uate)?|new college grad(uate)?|ncg|recent grad(uate)?|recent college grad(uate)?|rcg|university grad(uate)?|university hire|university programs?|university recruiting|campus( hire)?|early[- ]career|early in (career|profession)|early talent|emerging talent|entry[- ]level|entry\b|graduate program|fresh graduate|class of 202\d|202\d\s*(start|graduates?|new grad|university grad)|bs\/ms|phd new grad|junior|jr\.?|trainee|apprentice(ship)?|residen(cy|t)|rotational program|development program|leadership (development )?program|0\s*[-–]\s*2\s*years?)\b/i;

const LEVEL_ONE_RX = /\b(level\s*(i|1)|l1|ic1|sde\s*[- ]?(i|1)|swe\s*[- ]?(i|1)|sdet\s*[- ]?(i|1)|mts\s*[- ]?(i|1)|amts|gs-?(0?5|0?7)|(?:engineer|developer|programmer|scientist|analyst|sre)\s+(i|1))\b/i;
const LEVEL_RANGE_1_2_RX = /\b(i\s*[-/]\s*ii|i\s+or\s+ii|1\s*[-/]\s*2)\b/i;
const LEVEL_TWO_RX = /\b(level\s*(ii|2)|l2|ic2|sde\s*[- ]?(ii|2)|gs-?0?9|journey|(?:engineer|developer|scientist)\s+(ii|2))\b/i;
const AMBIGUOUS_MODIFIER_RX = /\b(associate|assoc\.?|analyst)\b/i;

const CORE_TECH_ROLE_RX =
  /\b(software engineer|software developer|software development engineer|software dev engineer|swe|sde|sdet|software engineer in test|full[- ]?stack|front[- ]?end|back[- ]?end|web developer|application(s)? developer|application software engineer|mobile (software )?(engineer|developer)|ios (software )?(engineer|developer)|android (software )?(engineer|developer)|platform (software )?engineer|infrastructure (software )?engineer|cloud (software |support |infrastructure |operations )?(engineer|associate)|devops engineer|site reliability engineer|sre|production engineer|release engineer|systems software engineer|systems development engineer|sysde|embedded software engineer|firmware (software )?engineer|kernel engineer|compiler (software )?engineer|gpu software engineer|graphics (software )?(engineer|programmer)|performance engineer|robotics software engineer|autonomy software engineer|simulation software engineer|flight software engineer|machine learning (software )?engineer|ml (software )?engineer|ai(\/ml)? (software )?engineer|applied ai engineer|applied scientist|research (software )?engineer|mlops engineer|data (platform |infrastructure )?engineer|analytics engineer|business intelligence engineer|bi (engineer|developer)|etl developer|database developer|sql developer|qa (automation )?engineer|test automation engineer|software test (engineer|developer)|software quality engineer|software verification engineer|security (software )?engineer|cybersecurity engineer|detection engineer|solutions engineer|technical solutions engineer|customer engineer|forward deployed (software )?engineer|integration engineer|developer (experience|productivity) engineer|tools (engineer|programmer)|product (software )?engineer|growth engineer|gameplay (engineer|programmer)|game (developer|programmer)|engine programmer|member of technical staff|mts|amts|programmer|salesforce developer|servicenow developer|rpa developer|computer scientist|computer engineer|quantitative developer|it developer|it application development|technology development program|technology analyst program|rotational program|apprenticeship|residency)\b/i;

const REVIEW_CAPPED_ROLE_RX =
  /\b(systems engineer|embedded systems engineer|linux systems engineer|automation engineer|reliability engineer|test engineer|quality engineer|validation engineer|implementation engineer|support engineer|technical support engineer|software support engineer|application support engineer|escalation engineer|founding engineer|technology associate|systems analyst|applications analyst|information systems analyst|information technology professional)\b/i;

const ADJACENT_ROLE_RX =
  /\b(data scientist|data analyst|qa analyst|security analyst|cybersecurity analyst|information security analyst|penetration tester|sales engineer|solutions consultant|technical consultant|associate consultant|deployment strategist|developer advocate|developer relations)\b/i;

export function evaluateTitle(
  rawTitle: string,
  options: { enableAdjacent?: boolean } = {},
): TitleEvaluation {
  const rawKey = rawTitle.trim().toLowerCase();
  const norm = normalizeTitleForKey(rawTitle);
  const reasonCodes: string[] = [];

  // Step 0: Catalogue first (exact raw-trimmed match before punctuation-collapsed fallback)
  const maps = getCatalogueMaps();
  const cat = maps.rawCatalogueMap.get(rawKey) ?? maps.catalogueMap.get(norm);
  if (cat) {
    reasonCodes.push(`CATALOGUE:${cat.id}`);
    return {
      decision: cat.decision,
      variantId: cat.id,
      family: cat.family,
      reasonCodes,
    };
  }

  // Step 2: Internships separate pipeline
  if (INTERN_RX.test(norm) && !/intern-to-full-time/i.test(norm)) {
    return { decision: 'INTERN', variantId: null, family: 'Internship / Co-op', reasonCodes: ['INTERN_TOKEN'] };
  }

  // Step 3: Hard negatives override everything (e.g., "Senior Software Engineer, New Grad Programs")
  if (HARD_NEGATIVE_RX.test(norm) || TITLE_YEARS_NEGATIVE_RX.test(norm)) {
    return { decision: 'EXCLUDE', variantId: null, family: 'Excluded Senior/Leadership', reasonCodes: ['HARD_NEGATIVE'] };
  }

  const hasEarly = EARLY_CAREER_MODIFIER_RX.test(norm);
  const hasAmbiguous = AMBIGUOUS_MODIFIER_RX.test(norm);

  // Soft negatives (standalone "lead" or "architect")
  if (SOFT_NEGATIVE_RX.test(norm)) {
    if (hasEarly || hasAmbiguous) {
      return { decision: 'REVIEW', variantId: null, family: 'Soft Negative + Early Signal', reasonCodes: ['SOFT_NEGATIVE_WITH_EARLY'] };
    }
    return { decision: 'EXCLUDE', variantId: null, family: 'Excluded Lead/Architect', reasonCodes: ['SOFT_NEGATIVE'] };
  }

  const hasCoreRole = CORE_TECH_ROLE_RX.test(norm);
  const hasReviewCappedRole = REVIEW_CAPPED_ROLE_RX.test(norm);
  const hasAdjacentRole = ADJACENT_ROLE_RX.test(norm);

  if (!hasCoreRole && !hasReviewCappedRole) {
    if (hasAdjacentRole) {
      if (options.enableAdjacent) {
        return { decision: 'REVIEW', variantId: null, family: 'Adjacent (Enabled)', reasonCodes: ['ADJACENT_ENABLED'] };
      }
      return { decision: 'ADJ', variantId: null, family: 'Adjacent (Off by Default)', reasonCodes: ['ADJACENT_FAMILY'] };
    }
    return { decision: 'EXCLUDE', variantId: null, family: 'Non-Tech Role', reasonCodes: ['NO_TECH_ROLE_TOKEN'] };
  }

  // Determine raw decision from grammar
  let decision: TitleDecision = 'REVIEW';
  if (hasEarly) {
    // DEC-CONFLICT-TITLE-01: Early-career modifier overrides II/2 (e.g., Google "Software Engineer II, Early Career")
    decision = 'MATCH';
    reasonCodes.push('GRAMMAR_EARLY_CAREER_MODIFIER');
    if (LEVEL_TWO_RX.test(norm)) {
      reasonCodes.push('DEC_CONFLICT_TITLE_01_II_EARLY');
    }
  } else if (LEVEL_RANGE_1_2_RX.test(norm)) {
    decision = 'REVIEW';
    reasonCodes.push('LEVEL_RANGE_I_II');
  } else if (LEVEL_ONE_RX.test(norm)) {
    decision = 'MATCH';
    reasonCodes.push('GRAMMAR_LEVEL_I');
  } else if (hasAmbiguous) {
    decision = 'MATCH_E';
    reasonCodes.push('GRAMMAR_AMBIGUOUS_MODIFIER');
  } else if (LEVEL_TWO_RX.test(norm)) {
    decision = 'REVIEW';
    reasonCodes.push('GRAMMAR_LEVEL_II');
  } else {
    decision = 'REVIEW';
    reasonCodes.push('BARE_ROLE_EXPERIENCE_CHECK');
  }

  // Step 9a: REVIEW-capped families never exceed REVIEW
  if (!hasCoreRole && hasReviewCappedRole && (decision === 'MATCH' || decision === 'MATCH_E')) {
    decision = 'REVIEW';
    reasonCodes.push('REVIEW_CAPPED_FAMILY');
  }

  return {
    decision,
    variantId: null,
    family: hasCoreRole ? 'Core Engineering (Grammar)' : 'Review-Capped Role',
    reasonCodes,
  };
}

export function evaluateExperience(description: string): ExperienceEvaluation {
  if (!description || !description.trim()) {
    return { decision: 'NOT_STATED', minYears: null, maxYears: null, evidence: null };
  }

  const gradMatch = description.match(
    /(graduating\s+(between|in)\s+[^.;\n]{3,60}|class of 202[5-8]|graduated within the last (12|18|24) months)/i,
  );
  if (gradMatch) {
    return {
      decision: 'EARLY_CAREER',
      minYears: 0,
      maxYears: 1,
      evidence: gradMatch[0].trim(),
    };
  }

  // Range e.g., "0-2 years", "1 to 2 years"
  const rangeMatch = description.match(/\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\+?\s*years?\s+(?:of\s+)?(?:[a-z]+\s+){0,4}experience/i);
  if (rangeMatch) {
    const min = parseInt(rangeMatch[1], 10);
    const max = parseInt(rangeMatch[2], 10);
    if (min <= 2 && max <= 3) {
      return { decision: 'EARLY_CAREER', minYears: min, maxYears: max, evidence: rangeMatch[0].trim() };
    }
    if (min >= 3) {
      return { decision: 'EXCLUDE_EXPERIENCE', minYears: min, maxYears: max, evidence: rangeMatch[0].trim() };
    }
    return { decision: 'AMBIGUOUS', minYears: min, maxYears: max, evidence: rangeMatch[0].trim() };
  }

  // Minimum / N+ years
  const singleMatch = description.match(
    /\b(?:minimum\s+(?:of\s+)?|at\s+least\s+)?(\d{1,2})\+?\s*(?:or more\s+)?years?\s+(?:of\s+)?(?:[a-z]+\s+){0,4}experience/i,
  );
  if (singleMatch) {
    const yrs = parseInt(singleMatch[1], 10);
    if (yrs <= 1) {
      return { decision: 'EARLY_CAREER', minYears: yrs, maxYears: null, evidence: singleMatch[0].trim() };
    }
    if (yrs === 2) {
      return { decision: 'AMBIGUOUS', minYears: 2, maxYears: null, evidence: singleMatch[0].trim() };
    }
    return { decision: 'EXCLUDE_EXPERIENCE', minYears: yrs, maxYears: null, evidence: singleMatch[0].trim() };
  }

  return { decision: 'NOT_STATED', minYears: null, maxYears: null, evidence: null };
}

export function extractEligibilityFacts(description: string): EligibilityFacts {
  const text = description || '';

  const citMatch = text.match(/[^.\n]{0,40}\b(u\.s\.\s*citizen(ship)?|united states citizen|u\.s\.\s*person|itar|ear)\b[^.\n]{0,60}/i);
  const clearMatch = text.match(/[^.\n]{0,40}\b(security clearance|public trust|secret clearance|top secret|ts\/sci|polygraph)\b[^.\n]{0,60}/i);
  const sponsMatch = text.match(
    /[^.\n]{0,40}\b(unable to sponsor|will not sponsor|does not sponsor|cannot sponsor|no visa sponsorship|sponsorship (is )?available|h-?1b|opt\/cpt|stem opt)\b[^.\n]{0,60}/i,
  );
  const authMatch = text.match(/[^.\n]{0,40}\b(authorized to work in the u\.?s\.?|work authorization)\b[^.\n]{0,60}/i);

  return {
    citizenship: citMatch ? citMatch[0].trim() : 'Not stated',
    clearance: clearMatch ? clearMatch[0].trim() : 'Not stated',
    sponsorship: sponsMatch ? sponsMatch[0].trim() : 'Not stated',
    workAuthorization: authMatch ? authMatch[0].trim() : 'Not stated',
  };
}

export function parseEmploymentType(
  rawField: string | null | undefined,
  title: string,
  description: string,
): FullQualificationResult['employmentType'] {
  const combined = `${rawField ?? ''} ${title}`.toLowerCase();
  if (/\b(intern|internship|co-?op)\b/.test(combined)) return 'internship';
  if (/\bcontract[- ]to[- ]hire\b/.test(combined)) return 'contract_to_hire';
  if (/\b(contractor|contract|c2c|w2 contract)\b/.test(combined)) return 'contract';
  if (/\bpart[- ]time\b/.test(combined)) return 'part_time';
  if (/\btemporary|temp\b/.test(combined)) return 'temporary';
  if (/\bseasonal\b/.test(combined)) return 'seasonal';
  if (/\bfull[- ]time|regular|permanent\b/.test(combined)) return 'full_time';
  if (/\bfull[- ]time\b/i.test(description)) return 'full_time';
  return 'unknown';
}

export function parsePublishedCompensation(
  rawComp: string | null | undefined,
  description: string,
  isWashingtonLocation: boolean,
): CompensationParsed {
  const textToScan = rawComp?.trim() ? rawComp : description;
  if (!textToScan) {
    return {
      min: null,
      max: null,
      currency: null,
      period: null,
      raw: null,
      source: null,
      payRangeMissing: isWashingtonLocation,
    };
  }

  // Annual salary range e.g. "$115,000 - $165,000" or "$120K - $150K"
  const annualRange = textToScan.match(
    /\$\s*(\d{2,3}(?:,\d{3})+|\d{2,3}\s*[kK])\s*(?:-|–|—|to)\s*\$\s*(\d{2,3}(?:,\d{3})+|\d{2,3}\s*[kK])/,
  );
  if (annualRange) {
    const parseNum = (s: string) => {
      const cleaned = s.replace(/,/g, '').trim().toLowerCase();
      return cleaned.endsWith('k') ? parseFloat(cleaned) * 1000 : parseFloat(cleaned);
    };
    const min = parseNum(annualRange[1]);
    const max = parseNum(annualRange[2]);
    if (min >= 20000 && max >= min) {
      return {
        min,
        max,
        currency: 'USD',
        period: 'year',
        raw: annualRange[0],
        source: rawComp ? 'structured_field' : 'description_text',
        payRangeMissing: false,
      };
    }
  }

  // Hourly range e.g. "$45 - $65 / hr"
  const hourlyRange = textToScan.match(
    /\$\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:-|–|to)\s*\$\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:\/|\s*per\s*)\s*(?:hr|hour)/i,
  );
  if (hourlyRange) {
    return {
      min: parseFloat(hourlyRange[1]),
      max: parseFloat(hourlyRange[2]),
      currency: 'USD',
      period: 'hour',
      raw: hourlyRange[0],
      source: rawComp ? 'structured_field' : 'description_text',
      payRangeMissing: false,
    };
  }

  return {
    min: null,
    max: null,
    currency: null,
    period: null,
    raw: rawComp?.trim() || null,
    source: rawComp?.trim() ? 'structured_field' : null,
    payRangeMissing: isWashingtonLocation && !rawComp?.trim(),
  };
}

export function redactDescriptionPii(text: string): string {
  return text
    .replace(/\b[A-Za-z0-9._%+-]+@(gmail|yahoo|outlook|hotmail|icloud)\.com\b/gi, '[redacted-personal-email]')
    .replace(/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, '[redacted-phone]');
}

const KNOWN_STAFFING_AGENCIES = new Set([
  'robert half',
  'tek systems',
  'teksystems',
  'insight global',
  'randstad',
  'kelly services',
  'apex systems',
  'kforce',
  'cybercoders',
  'modis',
  'akkodis',
  'aerotek',
]);

export function normalizeCompanyName(company: string): string {
  return company
    .toLowerCase()
    .replace(/,?\s*\b(inc\.?|llc|ltd\.?|corp\.?|corporation|co\.?|technologies|group)\b/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function detectStaffing(company: string, description: string): { flagged: boolean; evidence: string | null } {
  const norm = normalizeCompanyName(company);
  if (KNOWN_STAFFING_AGENCIES.has(norm)) {
    return { flagged: true, evidence: `Known staffing agency list: ${company}` };
  }
  const phrase = description.match(/\b(on behalf of our client|w2 contract through|our direct client|staffing partner)\b/i);
  if (phrase) {
    return { flagged: true, evidence: `Description phrase: "${phrase[0]}"` };
  }
  return { flagged: false, evidence: null };
}

export function qualifyJob(params: {
  title: string;
  company: string;
  locations: string[];
  description: string;
  rawEmploymentType?: string | null;
  rawCompensation?: string | null;
  postedAtConfidence?: 'HIGH' | 'MEDIUM' | 'LOW' | 'MISSING';
  isWatchedCompany?: boolean;
  isAllowedCompany?: boolean;
  geoOptions?: GeoPolicyOptions;
  enableAdjacent?: boolean;
}): FullQualificationResult {
  const titleEval = evaluateTitle(params.title, { enableAdjacent: params.enableAdjacent });
  const expEval = evaluateExperience(params.description);
  const geo = classifyJobLocations(params.locations, params.geoOptions);
  const employmentType = parseEmploymentType(params.rawEmploymentType, params.title, params.description);
  const isWa =
    geo.geoClass === 'EXACT_CITY' ||
    geo.geoClass === 'TRANSIT_CORRIDOR' ||
    geo.geoClass === 'NEAR_CITY' ||
    geo.geoClass === 'HYBRID_REGION';
  const compensation = parsePublishedCompensation(params.rawCompensation, params.description, isWa);
  const eligibilityFacts = extractEligibilityFacts(params.description);
  const staffing = detectStaffing(params.company, params.description);

  const reasonCodes = [...titleEval.reasonCodes, `GEO:${geo.geoClass}`, `EXP:${expEval.decision}`];

  // Compose final eligibility
  let eligibility: 'MATCH' | 'REVIEW' | 'INTERN' | 'EXCLUDE' = 'EXCLUDE';

  if (titleEval.decision === 'INTERN' || employmentType === 'internship') {
    eligibility = geo.geoClass === 'OUTSIDE_REGION' ? 'EXCLUDE' : 'INTERN';
  } else if (titleEval.decision === 'EXCLUDE' || titleEval.decision === 'ADJ') {
    eligibility = 'EXCLUDE';
  } else if (geo.geoClass === 'OUTSIDE_REGION') {
    eligibility = 'EXCLUDE';
  } else {
    // Combine title + experience
    if (titleEval.decision === 'MATCH') {
      if (expEval.decision === 'EXCLUDE_EXPERIENCE') {
        eligibility = 'REVIEW'; // Title early-career vs description 3+ yrs conflict -> REVIEW
        reasonCodes.push('CONFLICT_TITLE_VS_EXPERIENCE');
      } else {
        eligibility = 'MATCH';
      }
    } else if (titleEval.decision === 'MATCH_E') {
      if (expEval.decision === 'EXCLUDE_EXPERIENCE') {
        eligibility = 'EXCLUDE';
      } else {
        eligibility = 'MATCH';
        if (expEval.decision === 'NOT_STATED') reasonCodes.push('LEVEL_UNVERIFIED');
      }
    } else if (titleEval.decision === 'REVIEW') {
      if (expEval.decision === 'EARLY_CAREER') {
        eligibility = 'MATCH';
        reasonCodes.push('PROMOTED_BY_EARLY_EXPERIENCE');
      } else if (expEval.decision === 'EXCLUDE_EXPERIENCE') {
        eligibility = 'EXCLUDE';
      } else {
        eligibility = 'REVIEW';
      }
    }

    if (geo.geoClass === 'UNKNOWN' || geo.ferryReview) {
      if (eligibility === 'MATCH') eligibility = 'REVIEW';
    }
    if (staffing.flagged && !params.isAllowedCompany && eligibility === 'MATCH') {
      eligibility = 'REVIEW';
      reasonCodes.push('STAFFING_ROUTED_REVIEW');
    }
  }

  // Deterministic relevance score (rel_v1, §30.5 E-5)
  const titleWeight =
    titleEval.decision === 'MATCH' ? 40 : titleEval.decision === 'MATCH_E' ? 30 : titleEval.decision === 'REVIEW' ? 15 : 0;
  const geoWeightMap: Record<GeographyClass, number> = {
    EXACT_CITY: 25,
    TRANSIT_CORRIDOR: 22,
    NEAR_CITY: 18,
    HYBRID_REGION: 15,
    REMOTE_ELIGIBLE: 12,
    UNKNOWN: 5,
    OUTSIDE_REGION: 0,
  };
  const geoWeight = geoWeightMap[geo.geoClass];
  const dateWeight = params.postedAtConfidence === 'HIGH' ? 15 : params.postedAtConfidence === 'MEDIUM' ? 8 : 0;
  const expWeight =
    expEval.decision === 'EARLY_CAREER' ? 10 : expEval.decision === 'NOT_STATED' ? 5 : expEval.decision === 'AMBIGUOUS' ? 3 : 0;
  const watchWeight = params.isWatchedCompany ? 10 : 0;

  return {
    title: titleEval,
    experience: expEval,
    geographyClass: geo.geoClass,
    geographyPlace: geo.place,
    corridorTags: geo.corridorTags,
    workplaceType: geo.workplaceType,
    employmentType,
    compensation,
    eligibilityFacts,
    staffingFlag: staffing.flagged,
    staffingEvidence: staffing.evidence,
    eligibility,
    reasonCodes,
    relevanceScore: Math.min(100, titleWeight + geoWeight + dateWeight + expWeight + watchWeight),
    relevanceComponents: {
      title: titleWeight,
      geography: geoWeight,
      dateConfidence: dateWeight,
      experience: expWeight,
      watch: watchWeight,
    },
  };
}
