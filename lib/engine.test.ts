import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOwnerTitleCorpus, parseOwnerSourceCorpus } from './corpus';
import { classifySingleLocation, classifyJobLocations, LINK_1_LINE_STATIONS, LINK_2_LINE_EASTSIDE_STATIONS } from './geography';
import {
  evaluateTitle,
  evaluateExperience,
  extractEligibilityFacts,
  parsePublishedCompensation,
  qualifyJob,
} from './qualification';
import {
  canonicalizeUrl,
  validateOutboundUrl,
  computeIdentityKey,
  classifyHttpResponse,
  parseRetryAfter,
  computeBackoffDelayMs,
} from './dedupe';
import { evaluateSchedulerTick, classifyRunCompletion } from './scheduler';

test('Corpus accounting matches Prompt_V3 §3.3 exact numbers', () => {
  const titles = parseOwnerTitleCorpus();
  assert.equal(titles.totalLines, 105);
  assert.equal(titles.headings, 7);
  assert.equal(titles.titleLines, 82);
  assert.equal(titles.variantsCount, 86);
  assert.equal(titles.labels, 4);
  assert.equal(titles.searchExpressions, 4);
  assert.equal(titles.blanks, 8);
  assert.equal(titles.annotationsCount, 3);

  const sources = parseOwnerSourceCorpus();
  assert.equal(sources.totalLines, 395);
  assert.equal(sources.uniqueHosts, 366);
  assert.equal(sources.duplicateOccurrences, 29);
  assert.equal(sources.duplicatedHostsCount, 29);
  assert.equal(sources.wildcardsCount, 19);
  assert.equal(sources.wwwApexPairsCount, 9);
  assert.equal(sources.lines[9].disposition, 'typo'); // line 10 jobs.bitsotoatoms.com
  assert.equal(sources.lines[10].disposition, 'disabled'); // line 11 bs.com
});

test('Title engine satisfies owner variants, DEC-CONFLICT-TITLE-01, hard/soft negatives, and intern split', () => {
  const owner = parseOwnerTitleCorpus();
  for (const v of owner.variants) {
    const res = evaluateTitle(v.textRaw);
    assert.equal(res.decision, v.expectedDecision, `Expected ${v.id} (${v.textRaw}) -> ${v.expectedDecision}, got ${res.decision}`);
    assert.equal(res.variantId, v.id);
  }

  assert.equal(evaluateTitle('Software Engineer II, Early Career').decision, 'MATCH');
  assert.equal(evaluateTitle('Software Engineer II').decision, 'REVIEW');
  assert.equal(evaluateTitle('Senior Software Engineer, New Grad Programs').decision, 'EXCLUDE');
  assert.equal(evaluateTitle('Software Engineer Intern (Summer 2027)').decision, 'INTERN');
  assert.equal(evaluateTitle('Software Engineer, Leadership Tools').decision, 'REVIEW');
  assert.equal(evaluateTitle('Lead Software Engineer').decision, 'EXCLUDE');
  assert.equal(evaluateTitle('Associate Solutions Architect').decision, 'REVIEW');
});

test('Experience, verbatim eligibility facts, compensation, and staffing never infer absent data', () => {
  assert.equal(evaluateExperience('0-2 years of software engineering experience').decision, 'EARLY_CAREER');
  assert.equal(evaluateExperience('Minimum of 5 years experience required').decision, 'EXCLUDE_EXPERIENCE');
  assert.equal(evaluateExperience('Graduating in Spring 2027 with a BS in CS').decision, 'EARLY_CAREER');
  assert.equal(evaluateExperience('We build distributed systems.').decision, 'NOT_STATED');

  const factsAbsent = extractEligibilityFacts('Build reliable TypeScript services in Seattle.');
  assert.equal(factsAbsent.citizenship, 'Not stated');
  assert.equal(factsAbsent.clearance, 'Not stated');
  assert.equal(factsAbsent.sponsorship, 'Not stated');

  const factsPresent = extractEligibilityFacts('Must be a U.S. Citizen. Active Secret clearance required. Unable to sponsor visas.');
  assert.match(factsPresent.citizenship, /U\.S\. Citizen/i);
  assert.match(factsPresent.clearance, /Secret clearance/i);
  assert.match(factsPresent.sponsorship, /Unable to sponsor/i);

  const compMissing = parsePublishedCompensation(null, 'Competitive pay and benefits.', true);
  assert.equal(compMissing.min, null);
  assert.equal(compMissing.payRangeMissing, true);

  const compPresent = parsePublishedCompensation(null, 'Base salary range: $125,000 - $165,000 per year.', true);
  assert.equal(compPresent.min, 125000);
  assert.equal(compPresent.max, 165000);
  assert.equal(compPresent.payRangeMissing, false);

  const staffed = qualifyJob({
    title: 'Software Engineer I',
    company: 'Insight Global',
    locations: ['Seattle, WA'],
    description: '0-2 years experience on behalf of our client.',
  });
  assert.equal(staffed.staffingFlag, true);
  assert.equal(staffed.eligibility, 'REVIEW');
});

test('Geography corpus covers 2026 Link extensions and blocks Washington DC & same-name cities', () => {
  assert.equal(LINK_1_LINE_STATIONS.length, 27);
  assert.ok(LINK_1_LINE_STATIONS.some((s) => s.name === 'Pinehurst'));
  assert.ok(LINK_1_LINE_STATIONS.some((s) => s.name === 'Federal Way Downtown'));
  assert.ok(LINK_2_LINE_EASTSIDE_STATIONS.some((s) => s.name === 'Judkins Park'));
  assert.ok(LINK_2_LINE_EASTSIDE_STATIONS.some((s) => s.name === 'Mercer Island'));

  assert.equal(classifySingleLocation('Seattle, WA').geoClass, 'EXACT_CITY');
  assert.equal(classifySingleLocation('South Lake Union, Seattle').geoClass, 'EXACT_CITY');
  assert.equal(classifySingleLocation('Hybrid - Bellevue, WA').geoClass, 'HYBRID_REGION');
  assert.equal(classifySingleLocation('Puyallup, WA').geoClass, 'TRANSIT_CORRIDOR');
  assert.equal(classifySingleLocation('Washington, DC').geoClass, 'OUTSIDE_REGION');
  assert.equal(classifySingleLocation('Washington, District of Columbia').geoClass, 'OUTSIDE_REGION');
  assert.equal(classifySingleLocation('Washington').geoClass, 'UNKNOWN');
  assert.equal(classifySingleLocation('Bellevue, NE').geoClass, 'OUTSIDE_REGION');
  assert.equal(classifySingleLocation('Redmond, OR').geoClass, 'OUTSIDE_REGION');
  assert.equal(classifySingleLocation('Spokane, WA').geoClass, 'OUTSIDE_REGION');
  assert.equal(classifySingleLocation('Olympia, WA', { enableExtendedRing: false }).geoClass, 'OUTSIDE_REGION');
  assert.equal(classifySingleLocation('Olympia, WA', { enableExtendedRing: true }).geoClass, 'NEAR_CITY');
  assert.equal(classifyJobLocations(['Austin, TX', 'Bellevue, WA']).geoClass, 'EXACT_CITY');
});

test('URL canonicalization, SSRF guard, HTTP classifier, and 429 backoff invariants hold', () => {
  const u1 = canonicalizeUrl('https://boards.greenhouse.io/stripe/jobs/123?utm_source=linkedin&gh_jid=999&gh_src=abc#apply');
  const u2 = canonicalizeUrl('https://boards.greenhouse.io/stripe/jobs/123?gh_jid=999');
  assert.equal(u1, u2);
  assert.equal(canonicalizeUrl(u1), u1);

  assert.equal(validateOutboundUrl('http://127.0.0.1/admin').allowed, false);
  assert.equal(validateOutboundUrl('http://169.254.169.254/latest/meta-data').allowed, false);
  assert.equal(validateOutboundUrl('https://10.0.0.5/internal').allowed, false);
  assert.equal(validateOutboundUrl('https://user:pass@boards.greenhouse.io/jobs').allowed, false);
  assert.equal(validateOutboundUrl('javascript:alert(1)').allowed, false);
  assert.equal(validateOutboundUrl('https://boards-api.greenhouse.io/v1/boards/stripe/jobs').allowed, true);

  const id1 = computeIdentityKey({
    atsFamily: 'greenhouse',
    tenant: 'stripe',
    nativeId: '7012345',
    company: 'Stripe',
    canonicalUrl: u1,
    titleNormalized: 'software engineer new grad',
  });
  assert.equal(id1.key, 'native:greenhouse:stripe:7012345');

  assert.equal(classifyHttpResponse({ status: 200, bodyText: '   ' }), 'EMPTY_200');
  assert.equal(classifyHttpResponse({ status: 200, bodyText: '<html>Verify you are human CAPTCHA</html>' }), 'CHALLENGE');
  assert.equal(classifyHttpResponse({ status: 200, bodyText: '{"jobs":[]}', parsedJobCount: 0, previousSuccessJobCounts: [12, 14, 11], schemaValid: true }), 'SUSPICIOUS_ZERO');
  assert.equal(classifyHttpResponse({ status: 200, bodyText: '{"jobs":[]}', parsedJobCount: 0, previousSuccessJobCounts: [], schemaValid: true }), 'LEGITIMATE_ZERO');
  assert.equal(classifyHttpResponse({ status: 429, bodyText: 'Too Many Requests' }), 'HTTP_429');

  assert.equal(parseRetryAfter('45').ms, 45000);
  assert.equal(parseRetryAfter('invalid-date').kind, 'invalid');
  const backoff = computeBackoffDelayMs({ attemptNo: 2, retryAfterMs: 30000, policyFloorMs: 5000, randomFn: () => 0.5 });
  assert.equal(backoff.computedDelayMs, 30000);
});

test('Scheduler 5-hour downtime catch-up, DST safety, and internet outage rules (DR-01..DR-12)', () => {
  const t1400 = Date.UTC(2026, 11, 4, 22, 0, 0); // 14:00 PT
  const t1900 = Date.UTC(2026, 11, 5, 3, 0, 0); // 19:00 PT (5 hours later)

  // DR-01: 5-hour gap -> exactly 1 startup_catch_up with missedSlots = 2
  const dr01 = evaluateSchedulerTick({
    nowUtcMs: t1900,
    lastSuccessStartedAtMs: t1400,
    lastSuccessCompletedAtMs: t1400 + 60_000,
    lastTickAtMs: t1400 + 60_000,
    activeRunExists: false,
    paused: false,
    trigger: 'startup',
  });
  assert.equal(dr01.action, 'ENQUEUE_CATCH_UP');
  assert.equal(dr01.runKind, 'startup_catch_up');
  assert.equal(dr01.missedSlots, 2);
  assert.equal(dr01.recordDowntimeWindow, true);
  assert.equal(dr01.gapSeconds, 18000);

  // DR-04: Active run reused
  const dr04 = evaluateSchedulerTick({
    nowUtcMs: t1900,
    lastSuccessStartedAtMs: t1400,
    lastSuccessCompletedAtMs: t1400 + 60_000,
    lastTickAtMs: t1400 + 60_000,
    activeRunExists: true,
    paused: false,
    trigger: 'startup',
  });
  assert.equal(dr04.action, 'REUSE_ACTIVE');

  // DR-09: 40-minute downtime -> no catch-up
  const dr09 = evaluateSchedulerTick({
    nowUtcMs: t1400 + 40 * 60 * 1000,
    lastSuccessStartedAtMs: t1400,
    lastSuccessCompletedAtMs: t1400 + 60_000,
    lastTickAtMs: t1400 + 60_000,
    activeRunExists: false,
    paused: false,
    trigger: 'startup',
  });
  assert.equal(dr09.action, 'NONE');

  // DR-10: Negative clock skew -> clamped to 0, no negative gap
  const dr10 = evaluateSchedulerTick({
    nowUtcMs: t1400 - 10 * 60 * 1000,
    lastSuccessStartedAtMs: t1400,
    lastSuccessCompletedAtMs: t1400 + 60_000,
    lastTickAtMs: t1400 + 60_000,
    activeRunExists: false,
    paused: false,
    trigger: 'startup',
  });
  assert.equal(dr10.gapSeconds, 0);
  assert.equal(dr10.action, 'NONE');

  // DR-11: Internet outage while machine stays on -> failed_offline, does NOT trip circuit breakers
  const dr11 = classifyRunCompletion({
    sourcesAttempted: 10,
    sourcesSucceeded: 0,
    networkFailures: 9,
    connectivityProbeFailed: true,
  });
  assert.equal(dr11.runState, 'failed_offline');
  assert.equal(dr11.advanceCadenceWatermark, false);
  assert.equal(dr11.tripCircuitBreakers, false);

  // DR-12: Partial run advances cadence watermark
  const dr12 = classifyRunCompletion({
    sourcesAttempted: 10,
    sourcesSucceeded: 7,
    networkFailures: 1,
    connectivityProbeFailed: false,
  });
  assert.equal(dr12.runState, 'partial');
  assert.equal(dr12.advanceCadenceWatermark, true);
});
