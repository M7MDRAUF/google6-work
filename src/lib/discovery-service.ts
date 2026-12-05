import crypto from 'crypto';
import { eq, and, sql, desc } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  appSettings,
  downtimeWindows,
  errorOccurrences,
  jobs,
  newJobEvents,
  notificationOutbox,
  rateLimitEvents,
  schedulerState,
  searchRuns,
  sourceAttempts,
  sources,
  systemEvents,
  titleVariants,
} from '../db/schema.ts';
import { parseOwnerSourceCorpus, parseOwnerTitleCorpus, normalizeTitleForKey } from '../../lib/corpus';
import { V2_TITLE_CANDIDATES, VERIFIED_PUBLIC_ATS_BOARDS } from '../../lib/owner-corpus-raw';
import { fetchPublicAtsBoard, extractJobFromSingleUrl, RawFetchedJob } from '../../lib/adapters';
import {
  computeIdentityKey,
  canonicalizeUrl,
  isManualOnlyHost,
  validateOutboundUrl,
} from '../../lib/dedupe';
import { normalizeCompanyName, qualifyJob, redactDescriptionPii } from '../../lib/qualification';
import { classifyRunCompletion, evaluateCatchUpNeed, DEFAULT_CADENCE_SECONDS } from '../../lib/scheduler';
import type { GeoPolicyOptions } from '../../lib/geography';

let corpusSeedPromise: Promise<void> | null = null;

/**
 * Idempotently seeds Cloud SQL with:
 * - 395 owner source lines + 12 verified public ATS boards
 * - 86 owner title variants + 62 V2 candidates
 * - Singleton scheduler_state row (id=1)
 * - Default app_settings policy keys
 */
export async function ensureCorpusSeeded(): Promise<void> {
  if (!corpusSeedPromise) {
    corpusSeedPromise = (async () => {
      // 1. Singleton scheduler_state
      await db
        .insert(schedulerState)
        .values({
          id: 1,
          cadenceSeconds: DEFAULT_CADENCE_SECONDS,
          paused: false,
          baselineEstablished: false,
          lastAcknowledgedEventId: 0,
        })
        .onConflictDoNothing();

      // 2. Check if sources already seeded
      const [{ count: srcCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(sources);

      if (srcCount < 10) {
        const ownerSources = parseOwnerSourceCorpus();
        const sourceRows = ownerSources.lines.map((line) => ({
          sourceKey: `OWN-SRC-L${String(line.lineNo).padStart(3, '0')}`,
          origin: 'owner',
          rawValue: line.rawValue,
          lineNo: line.lineNo,
          host: line.host,
          patternKind: line.patternKind,
          atsFamily: line.atsFamily,
          tenant: null as string | null,
          site: null as string | null,
          endpointTemplate: null as string | null,
          accessMethod: line.disposition === 'manual' ? 'manual' : 'api',
          robotsState: 'unchecked',
          tosState: line.disposition === 'manual' ? 'manual_only' : 'unchecked',
          complianceState:
            line.disposition === 'manual' ? 'manual_only' : 'pending_review',
          disposition: line.disposition,
          dispositionReason: line.dispositionReason,
          duplicateOf: line.duplicateOf ?? null,
          health: 'unknown',
        }));

        // Batch insert owner sources in chunks of 100
        for (let i = 0; i < sourceRows.length; i += 100) {
          await db
            .insert(sources)
            .values(sourceRows.slice(i, i + 100))
            .onConflictDoNothing();
        }

        // Insert verified public ATS boards (enabled by default for real live discovery)
        const boardRows = VERIFIED_PUBLIC_ATS_BOARDS.map((b) => ({
          sourceKey: b.sourceKey,
          origin: 'v3',
          rawValue: b.endpointTemplate,
          lineNo: null,
          host: b.host,
          patternKind: 'exact',
          atsFamily: b.atsFamily,
          tenant: b.tenant,
          site: b.company,
          endpointTemplate: b.endpointTemplate,
          accessMethod: 'api',
          robotsState: 'allowed',
          tosState: 'public_api',
          complianceState: 'approved',
          disposition: 'enabled',
          dispositionReason: `Verified public ${b.atsFamily} job board API for ${b.company} (${b.notes})`,
          duplicateOf: null,
          health: 'healthy',
        }));

        await db.insert(sources).values(boardRows).onConflictDoNothing();
      }

      // 3. Seed title variants if empty
      const [{ count: titleCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(titleVariants);

      if (titleCount < 10) {
        const ownerTitles = parseOwnerTitleCorpus();
        const ownerRows = ownerTitles.variants.map((v) => ({
          id: v.id,
          origin: 'owner',
          lineNo: v.lineNo,
          textRaw: v.textRaw,
          textNormalized: v.textNormalized,
          family: v.family,
          expectedDecision: v.expectedDecision,
          active: true,
          notes: v.annotation ?? null,
        }));

        const v2Rows = V2_TITLE_CANDIDATES.map((v) => ({
          id: v.id,
          origin: 'v2',
          lineNo: null,
          textRaw: v.text,
          textNormalized: normalizeTitleForKey(v.text),
          family: 'V2 Candidate',
          expectedDecision: v.decision,
          active: true,
          notes: null,
        }));

        await db
          .insert(titleVariants)
          .values([...ownerRows, ...v2Rows])
          .onConflictDoNothing();
      }

      // 4. Default policy settings
      const defaultSettings: Array<{ key: string; value: unknown }> = [
        { key: 'geo.includeRemote', value: true },
        { key: 'geo.includeHybrid', value: true },
        { key: 'geo.includeExtendedRing', value: false },
        { key: 'titles.enableAdjacent', value: false },
        { key: 'staffing.defaultAction', value: 'review' },
        { key: 'notifications.quietHoursStart', value: '22:00' },
        { key: 'notifications.quietHoursEnd', value: '07:00' },
        { key: 'notifications.maxPerRun', value: 15 },
      ];
      for (const s of defaultSettings) {
        await db.insert(appSettings).values(s).onConflictDoNothing();
      }
    })().catch((err) => {
      corpusSeedPromise = null;
      throw err;
    });
  }
  return corpusSeedPromise;
}

export async function getGeoAndTitlePolicy(): Promise<{
  geoOptions: GeoPolicyOptions;
  enableAdjacent: boolean;
}> {
  const rows = await db.select().from(appSettings);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    geoOptions: {
      includeRemote: map.get('geo.includeRemote') !== false,
      includeHybrid: map.get('geo.includeHybrid') !== false,
      includeExtendedRing: map.get('geo.includeExtendedRing') === true,
    },
    enableAdjacent: map.get('titles.enableAdjacent') === true,
  };
}

async function emitSystemEvent(
  runId: number | null,
  type: string,
  payload: Record<string, unknown>,
) {
  const [ev] = await db
    .insert(systemEvents)
    .values({
      runId,
      type,
      payload,
    })
    .returning();
  return ev;
}

function makePublicErrorId(): string {
  return `ERR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function ingestJobRecord(params: {
  raw: RawFetchedJob;
  sourceId: number | null;
  runId: number | null;
  isBaselineRun: boolean;
  isCatchUpRun: boolean;
  origin: 'polled' | 'manual' | 'email_intake';
  linkState?: string;
  geoOptions: GeoPolicyOptions;
  enableAdjacent: boolean;
}): Promise<{
  jobId: number;
  isNew: boolean;
  isEligible: boolean;
  eligibility: 'MATCH' | 'REVIEW' | 'INTERN' | 'EXCLUDE';
  wasInserted: boolean;
}> {
  const canonUrl = canonicalizeUrl(params.raw.detailUrl);
  const identityKey = computeIdentityKey({
    atsFamily: params.raw.atsFamily,
    tenant: params.raw.sourceHost,
    nativeId: params.raw.nativeId,
    company: params.raw.company,
    requisitionId: params.raw.requisitionId,
    canonicalUrl: canonUrl,
    titleNormalized: normalizeTitleForKey(params.raw.title),
    primaryLocation: params.raw.locations[0] ?? null,
  }).key;

  const redactedDesc = redactDescriptionPii(params.raw.descriptionText || '');
  const qual = qualifyJob({
    title: params.raw.title,
    company: params.raw.company,
    locations: params.raw.locations,
    description: redactedDesc,
    rawEmploymentType: params.raw.rawEmploymentType,
    rawCompensation: params.raw.rawCompensation,
    postedAtConfidence: params.raw.postedAtConfidence,
    geoOptions: params.geoOptions,
    enableAdjacent: params.enableAdjacent,
  });

  const existing = await db
    .select()
    .from(jobs)
    .where(eq(jobs.identityKey, identityKey))
    .limit(1);

  const now = new Date();
  let jobId: number;
  let wasInserted = false;

  if (existing.length === 0) {
    const [inserted] = await db
      .insert(jobs)
      .values({
        identityKey,
        sourceId: params.sourceId,
        sourceHost: params.raw.sourceHost,
        atsFamily: params.raw.atsFamily,
        nativeId: params.raw.nativeId,
        requisitionId: params.raw.requisitionId,
        canonicalUrl: canonUrl,
        detailUrl: params.raw.detailUrl,
        applyUrl: params.raw.applyUrl,
        company: params.raw.company,
        companyNormalized: normalizeCompanyName(params.raw.company),
        titleRaw: params.raw.title,
        titleNormalized: normalizeTitleForKey(params.raw.title),
        locationsRaw: params.raw.locations,
        workplaceType: qual.workplaceType,
        employmentType: qual.employmentType,
        descriptionText: redactedDesc,
        compensationMin: qual.compensation.min !== null ? String(qual.compensation.min) : null,
        compensationMax: qual.compensation.max !== null ? String(qual.compensation.max) : null,
        compensationCurrency: qual.compensation.currency,
        compensationPeriod: qual.compensation.period,
        compensationRaw: qual.compensation.raw,
        compensationSource: qual.compensation.source,
        payRangeMissing: qual.compensation.payRangeMissing,
        postedAt: params.raw.postedAt,
        postedAtRaw: params.raw.postedAtRaw,
        postedAtSource: params.raw.postedAtSource,
        postedAtConfidence: params.raw.postedAtConfidence,
        firstSeenAt: now,
        firstSeenRunId: params.runId,
        lastSeenAt: now,
        lastSeenRunId: params.runId,
        seenCount: 1,
        isBaseline: params.isBaselineRun,
        state: 'open',
        missingStreak: 0,
        staffingFlag: qual.staffingFlag,
        staffingEvidence: qual.staffingEvidence,
        closingAt: params.raw.closingAt,
        origin: params.origin,
        linkState: params.linkState ?? 'verified',
        linkValidatedAt: now,
        linkFinalUrl: params.raw.detailUrl,
        titleDecision: qual.title.decision,
        titleVariantId: qual.title.variantId,
        titleFamily: qual.title.family,
        experienceDecision: qual.experience.decision,
        experienceMinYears: qual.experience.minYears,
        experienceMaxYears: qual.experience.maxYears,
        experienceEvidence: qual.experience.evidence,
        geographyClass: qual.geographyClass,
        geographyPlace: qual.geographyPlace,
        corridorTags: qual.corridorTags,
        eligibility: qual.eligibility,
        reasonCodes: qual.reasonCodes,
        eligibilityFacts: qual.eligibilityFacts,
        relevanceScore: qual.relevanceScore,
        relevanceComponents: qual.relevanceComponents,
      })
      .returning({ id: jobs.id });
    jobId = inserted.id;
    wasInserted = true;
  } else {
    // INV-01 & INV-02: Never overwrite firstSeenAt or firstSeenRunId; update lastSeenAt & seenCount
    const row = existing[0];
    jobId = row.id;
    await db
      .update(jobs)
      .set({
        lastSeenAt: now,
        lastSeenRunId: params.runId ?? row.lastSeenRunId,
        seenCount: row.seenCount + 1,
        missingStreak: 0,
        state: row.state === 'closed' ? 'reopened' : 'open',
        titleDecision: qual.title.decision,
        geographyClass: qual.geographyClass,
        geographyPlace: qual.geographyPlace,
        corridorTags: qual.corridorTags,
        eligibility: qual.eligibility,
        reasonCodes: qual.reasonCodes,
        relevanceScore: qual.relevanceScore,
        relevanceComponents: qual.relevanceComponents,
        updatedAt: now,
      })
      .where(eq(jobs.id, jobId));
  }

  const isEligible = qual.eligibility === 'MATCH' || qual.eligibility === 'REVIEW' || qual.eligibility === 'INTERN';
  let isNew = false;

  // INV-02 & INV-03: Emit new_job_events AT MOST ONCE EVER (UNIQUE job_id), and NEVER during baseline runs
  if (wasInserted && isEligible && !params.isBaselineRun) {
    const insertedEvent = await db
      .insert(newJobEvents)
      .values({
        jobId,
        runId: params.runId,
        kind: params.isCatchUpRun ? 'catch_up_new' : 'new',
      })
      .onConflictDoNothing()
      .returning({ id: newJobEvents.id });

    if (insertedEvent.length > 0) {
      isNew = true;
    }
  }

  return {
    jobId,
    isNew,
    isEligible,
    eligibility: qual.eligibility,
    wasInserted,
  };
}

export interface ExecuteRunParams {
  kind: 'baseline' | 'manual' | 'scheduled' | 'startup_catch_up' | 'offline_catch_up';
  trigger: string;
  maxBoards?: number;
  simulatedGapSeconds?: number;
  simulateOffline?: boolean;
}

export async function executeDiscoveryRun(params: ExecuteRunParams) {
  await ensureCorpusSeeded();
  const policy = await getGeoAndTitlePolicy();

  const [sched] = await db
    .select()
    .from(schedulerState)
    .where(eq(schedulerState.id, 1))
    .limit(1);

  const now = new Date();
  const isBaselineRun =
    params.kind === 'baseline' || !(sched?.baselineEstablished ?? false);
  const effectiveKind = isBaselineRun ? 'baseline' : params.kind;
  const isCatchUpRun =
    effectiveKind === 'startup_catch_up' || effectiveKind === 'offline_catch_up';

  // Downtime window creation for catch-up runs (including 5-hour drill DR-05)
  let downtimeWindowId: number | null = null;
  if (isCatchUpRun) {
    const gapSec =
      params.simulatedGapSeconds && params.simulatedGapSeconds > 0
        ? params.simulatedGapSeconds
        : Math.max(
            7201,
            sched?.lastSuccessCompletedAt
              ? Math.floor((now.getTime() - sched.lastSuccessCompletedAt.getTime()) / 1000)
              : 18000,
          );
    const gapStart = new Date(now.getTime() - gapSec * 1000);
    const evalRes = evaluateCatchUpNeed({
      lastSuccessAt: gapStart,
      now,
      cadenceSeconds: sched?.cadenceSeconds ?? DEFAULT_CADENCE_SECONDS,
      paused: false,
    });
    const [dw] = await db
      .insert(downtimeWindows)
      .values({
        gapStart,
        gapEnd: now,
        gapSeconds: gapSec,
        missedSlots: Math.max(1, evalRes.missedSlots),
        detectionReason: effectiveKind === 'offline_catch_up' ? 'offline' : 'startup',
      })
      .returning();
    downtimeWindowId = dw.id;
  }

  const enabledSources = await db
    .select()
    .from(sources)
    .where(and(eq(sources.disposition, 'enabled'), eq(sources.accessMethod, 'api')))
    .orderBy(sources.id);

  const selectedSources = enabledSources.slice(0, params.maxBoards ?? 12);

  // Create search_run record
  const [run] = await db
    .insert(searchRuns)
    .values({
      kind: effectiveKind,
      trigger: params.trigger,
      scheduledFor: now,
      startedAt: now,
      state: 'running',
      sinceWatermark: sched?.lastSuccessCompletedAt ?? null,
      downtimeWindowId,
      sourcesTotal: selectedSources.length,
      isBaseline: isBaselineRun,
    })
    .returning();

  if (downtimeWindowId) {
    await db
      .update(downtimeWindows)
      .set({ catchUpRunId: run.id })
      .where(eq(downtimeWindows.id, downtimeWindowId));
  }

  await emitSystemEvent(run.id, 'run.started', {
    runId: run.id,
    kind: effectiveKind,
    trigger: params.trigger,
    isBaseline: isBaselineRun,
    sourcesTotal: selectedSources.length,
    downtimeWindowId,
  });

  // Simulated internet outage drill (DR-07: failed_offline without tripping circuit breakers)
  if (params.simulateOffline) {
    const errId = makePublicErrorId();
    await db.insert(errorOccurrences).values({
      publicErrorId: errId,
      code: 'E_NET_OFFLINE',
      classification: 'NETWORK_OFFLINE',
      runId: run.id,
      sourceHost: null,
      stage: 'connectivity_check',
      messageSafe:
        'Connectivity check detected no outbound internet access. Source circuit breakers were preserved and run was recorded as failed_offline.',
      retryable: true,
      retryAt: new Date(Date.now() + 300_000),
      remediation:
        'Restore internet connectivity; the scheduler will automatically coalesce missed slots into one offline_catch_up run.',
    });

    await emitSystemEvent(run.id, 'error.recorded', {
      publicErrorId: errId,
      code: 'E_NET_OFFLINE',
      messageSafe: 'Host offline — source circuit breakers unchanged.',
    });

    const completedAt = new Date();
    const [updatedRun] = await db
      .update(searchRuns)
      .set({
        state: 'failed_offline',
        completedAt,
        errorsTotal: 1,
        updatedAt: completedAt,
      })
      .where(eq(searchRuns.id, run.id))
      .returning();

    await emitSystemEvent(run.id, 'run.completed', {
      runId: run.id,
      state: 'failed_offline',
      sourcesSucceeded: 0,
      sourcesFailed: 0,
      jobsNew: 0,
    });

    return updatedRun;
  }

  let sourcesSucceeded = 0;
  let sourcesFailed = 0;
  let jobsRaw = 0;
  let jobsValid = 0;
  let jobsEligible = 0;
  let jobsNew = 0;
  let jobsDuplicate = 0;
  let errorsTotal = 0;
  let rateLimitsTotal = 0;
  let retriesScheduled = 0;

  // Bounded concurrency pool (concurrency = 4)
  const concurrency = 4;
  let cursor = 0;

  async function processSource(src: typeof selectedSources[number]) {
    const startedAt = new Date();
    await emitSystemEvent(run.id, 'source.started', {
      sourceId: src.id,
      sourceKey: src.sourceKey,
      company: src.site || src.host,
      host: src.host,
      atsFamily: src.atsFamily,
    });

    const result = await fetchPublicAtsBoard({
      atsFamily: src.atsFamily,
      tenant: src.tenant || '',
      companyName: src.site || src.host,
      endpointTemplate: src.endpointTemplate || '',
      sourceHost: src.host,
    });

    const endedAt = new Date();
    const [attempt] = await db
      .insert(sourceAttempts)
      .values({
        runId: run.id,
        sourceId: src.id,
        sourceHost: src.host,
        attemptNo: 1,
        method: 'GET',
        requestUrlRedacted: result.requestUrlRedacted,
        finalUrlRedacted: result.finalUrlRedacted,
        httpStatus: result.httpStatus,
        durationMs: result.durationMs,
        bytesDecoded: result.bytesDecoded,
        contentType: result.contentType,
        outcomeClass: result.outcomeClass,
        retryable: result.retryable,
        retryAt: result.rateLimit?.scheduledRetryAt ?? null,
        jobsFound: result.jobs.length,
        startedAt,
        endedAt,
      })
      .returning();

    // Persist 429 rate limit event BEFORE any retry
    if (result.rateLimit) {
      rateLimitsTotal += 1;
      retriesScheduled += 1;
      await db.insert(rateLimitEvents).values({
        attemptId: attempt.id,
        runId: run.id,
        host: src.host,
        urlRedacted: result.requestUrlRedacted,
        httpStatus: result.rateLimit.httpStatus,
        retryAfterRaw: result.rateLimit.retryAfterRaw,
        retryAfterKind: result.rateLimit.retryAfterKind,
        retryAfterMs: result.rateLimit.retryAfterMs,
        policyFloorMs: result.rateLimit.policyFloorMs,
        computedDelayMs: result.rateLimit.computedDelayMs,
        jitterMs: result.rateLimit.jitterMs,
        scheduledRetryAt: result.rateLimit.scheduledRetryAt,
        attemptNo: 1,
        terminalDisposition: 'RETRY_SCHEDULED',
      });
      await emitSystemEvent(run.id, 'source.rate_limited', {
        sourceKey: src.sourceKey,
        host: src.host,
        httpStatus: result.rateLimit.httpStatus,
        retryAfterRaw: result.rateLimit.retryAfterRaw,
        computedDelayMs: result.rateLimit.computedDelayMs,
        scheduledRetryAt: result.rateLimit.scheduledRetryAt.toISOString(),
      });
    }

    if (!result.ok) {
      sourcesFailed += 1;
      errorsTotal += 1;
      const errId = makePublicErrorId();
      await db.insert(errorOccurrences).values({
        publicErrorId: errId,
        code: `E_HTTP_${result.outcomeClass}`,
        classification: result.outcomeClass,
        runId: run.id,
        sourceHost: src.host,
        stage: 'adapter_fetch',
        messageSafe: result.errorSafe || `Source fetch failed (${result.outcomeClass})`,
        retryable: result.retryable,
        retryAt: result.rateLimit?.scheduledRetryAt ?? null,
        remediation:
          result.outcomeClass === 'HTTP_429'
            ? 'Backoff scheduled automatically respecting Retry-After.'
            : 'Source isolated; other boards continued normally.',
      });

      await db
        .update(sources)
        .set({
          lastAttemptAt: endedAt,
          consecutiveFailures: src.consecutiveFailures + 1,
          health: src.consecutiveFailures + 1 >= 3 ? 'unhealthy' : 'degraded',
          nextRetryAt: result.rateLimit?.scheduledRetryAt ?? null,
          updatedAt: endedAt,
        })
        .where(eq(sources.id, src.id));

      await emitSystemEvent(run.id, 'source.failed', {
        sourceKey: src.sourceKey,
        company: src.site || src.host,
        outcomeClass: result.outcomeClass,
        httpStatus: result.httpStatus,
        publicErrorId: errId,
      });
      return;
    }

    sourcesSucceeded += 1;
    let boardEligible = 0;
    let boardNew = 0;

    // Prioritize Seattle / WA / Remote / Early-career candidates to keep DB crisp and fast
    for (const rawJob of result.jobs) {
      jobsRaw += 1;
      const urlCheck = validateOutboundUrl(rawJob.detailUrl);
      if (!urlCheck.allowed) continue;
      jobsValid += 1;

      // Pre-evaluate qualification quickly before DB upsert so we only store relevant/reviewable/intern jobs
      // (while still counting every raw posting for honest run funnel metrics)
      const quickQual = qualifyJob({
        title: rawJob.title,
        company: rawJob.company,
        locations: rawJob.locations,
        description: rawJob.descriptionText,
        rawEmploymentType: rawJob.rawEmploymentType,
        rawCompensation: rawJob.rawCompensation,
        postedAtConfidence: rawJob.postedAtConfidence,
        geoOptions: policy.geoOptions,
        enableAdjacent: policy.enableAdjacent,
      });

      if (quickQual.eligibility === 'EXCLUDE') {
        continue;
      }

      const ingested = await ingestJobRecord({
        raw: rawJob,
        sourceId: src.id,
        runId: run.id,
        isBaselineRun,
        isCatchUpRun,
        origin: 'polled',
        geoOptions: policy.geoOptions,
        enableAdjacent: policy.enableAdjacent,
      });

      if (ingested.isEligible) {
        jobsEligible += 1;
        boardEligible += 1;
      }
      if (ingested.isNew) {
        jobsNew += 1;
        boardNew += 1;
      } else if (!ingested.wasInserted) {
        jobsDuplicate += 1;
      }
    }

    await db
      .update(sources)
      .set({
        lastAttemptAt: endedAt,
        lastSuccessAt: endedAt,
        sourceBaselineEstablishedAt: src.sourceBaselineEstablishedAt ?? endedAt,
        consecutiveFailures: 0,
        health: 'healthy',
        nextRetryAt: null,
        updatedAt: endedAt,
      })
      .where(eq(sources.id, src.id));

    await emitSystemEvent(run.id, 'source.completed', {
      sourceKey: src.sourceKey,
      company: src.site || src.host,
      jobsRaw: result.jobs.length,
      jobsEligible: boardEligible,
      jobsNew: boardNew,
      durationMs: result.durationMs,
    });
  }

  const workers = Array.from({ length: Math.min(concurrency, selectedSources.length) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= selectedSources.length) break;
      await processSource(selectedSources[idx]);
    }
  });

  await Promise.all(workers);

  const completion = classifyRunCompletion({
    sourcesAttempted: selectedSources.length,
    sourcesSucceeded,
    networkFailures: sourcesFailed,
    connectivityProbeFailed: false,
  });
  const finalState = completion.runState;

  // Notifications: INV-03 baseline runs emit 0 notifications; catch-up runs emit 1 digest; normal runs emit up to cap
  let notificationsAttempted = 0;
  let notificationsDelivered = 0;

  if (!isBaselineRun && jobsNew > 0) {
    notificationsAttempted = 1;
    const notifTitle = isCatchUpRun
      ? `Catch-up digest: ${jobsNew} new Puget Sound role${jobsNew === 1 ? '' : 's'} recovered`
      : `${jobsNew} new Puget Sound early-career role${jobsNew === 1 ? '' : 's'} discovered`;
    const notifBody = isCatchUpRun
      ? `Coalesced catch-up run #${run.id} scanned ${sourcesSucceeded}/${selectedSources.length} verified ATS boards and recovered ${jobsNew} newly seen eligible roles.`
      : `Run #${run.id} scanned ${sourcesSucceeded}/${selectedSources.length} verified ATS boards and discovered ${jobsNew} newly seen eligible roles.`;

    await db
      .insert(notificationOutbox)
      .values({
        runId: run.id,
        channel: 'in_app',
        destinationRef: 'inbox',
        idempotencyKey: `run-${run.id}-digest`,
        title: notifTitle,
        body: notifBody,
        state: 'delivered',
        isDigest: isCatchUpRun,
        attempts: 1,
      })
      .onConflictDoNothing();
    notificationsDelivered = 1;
  }

  const completedAt = new Date();
  const [completedRun] = await db
    .update(searchRuns)
    .set({
      state: finalState,
      completedAt,
      heartbeatAt: completedAt,
      sourcesSucceeded,
      sourcesFailed,
      jobsRaw,
      jobsValid,
      jobsEligible,
      jobsNew,
      jobsDuplicate,
      errorsTotal,
      rateLimitsTotal,
      retriesScheduled,
      notificationsAttempted,
      notificationsDelivered,
      updatedAt: completedAt,
    })
    .where(eq(searchRuns.id, run.id))
    .returning();

  if (downtimeWindowId) {
    await db
      .update(downtimeWindows)
      .set({ recoveredNewCount: jobsNew })
      .where(eq(downtimeWindows.id, downtimeWindowId));
  }

  // Advance global scheduler watermark only on full 'succeeded' runs (DR-10 partial runs keep per-source watermarks)
  const schedUpdates: Record<string, unknown> = {
    lastTickAt: completedAt,
    updatedAt: completedAt,
  };
  if (isBaselineRun && (finalState === 'succeeded' || finalState === 'partial')) {
    schedUpdates.baselineEstablished = true;
    schedUpdates.baselineRunId = run.id;
  }
  if (finalState === 'succeeded') {
    schedUpdates.lastSuccessRunId = run.id;
    schedUpdates.lastSuccessStartedAt = now;
    schedUpdates.lastSuccessCompletedAt = completedAt;
  }

  await db
    .update(schedulerState)
    .set(schedUpdates)
    .where(eq(schedulerState.id, 1));

  await emitSystemEvent(run.id, 'run.completed', {
    runId: run.id,
    state: finalState,
    isBaseline: isBaselineRun,
    sourcesSucceeded,
    sourcesFailed,
    jobsRaw,
    jobsEligible,
    jobsNew,
    jobsDuplicate,
    rateLimitsTotal,
  });

  return completedRun;
}

export async function addJobManuallyOrByUrl(params: {
  url: string;
  titleOverride?: string;
  companyOverride?: string;
  locationOverride?: string;
  descriptionOverride?: string;
  compensationOverride?: string;
  employmentTypeOverride?: string;
}) {
  await ensureCorpusSeeded();
  const policy = await getGeoAndTitlePolicy();

  const ssrf = validateOutboundUrl(params.url);
  if (!ssrf.allowed) {
    return { ok: false as const, error: ssrf.reason || 'Invalid URL' };
  }

  const parsedUrl = new URL(params.url);
  const host = parsedUrl.hostname.toLowerCase();
  const manualOnly = isManualOnlyHost(host);

  let extracted: {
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
  } | null = null;

  if (!manualOnly) {
    const fetchRes = await extractJobFromSingleUrl(params.url);
    if (fetchRes.ok && fetchRes.extracted) {
      extracted = fetchRes.extracted;
    }
  }

  const title = (params.titleOverride?.trim() || extracted?.title || '').trim();
  const company = (params.companyOverride?.trim() || extracted?.company || host.replace(/^www\./, '')).trim();
  if (!title) {
    return {
      ok: false as const,
      manualRequired: manualOnly,
      error: manualOnly
        ? `${host} is a manual-only source (not fetched automatically). Please provide the job title, company, and location below.`
        : 'Could not extract a job title from the target URL. Please enter the job title manually.',
    };
  }

  const locations = params.locationOverride?.trim()
    ? params.locationOverride.split(';').map((s) => s.trim()).filter(Boolean)
    : extracted?.locations ?? [];

  const rawJob: RawFetchedJob = {
    nativeId: null,
    requisitionId: null,
    company,
    title,
    locations,
    detailUrl: extracted?.finalUrl || params.url,
    applyUrl: extracted?.finalUrl || params.url,
    descriptionText: params.descriptionOverride?.trim() || extracted?.descriptionText || '',
    rawEmploymentType: params.employmentTypeOverride?.trim() || extracted?.rawEmploymentType || null,
    rawCompensation: params.compensationOverride?.trim() || extracted?.rawCompensation || null,
    postedAt: extracted?.postedAt ?? null,
    postedAtRaw: extracted?.postedAtRaw ?? null,
    postedAtSource: extracted?.postedAt ? 'jsonld.datePosted' : null,
    postedAtConfidence: extracted?.postedAtConfidence ?? 'MISSING',
    closingAt: null,
    atsFamily: manualOnly ? 'manual' : 'employer_direct',
    sourceHost: host,
  };

  const ingested = await ingestJobRecord({
    raw: rawJob,
    sourceId: null,
    runId: null,
    isBaselineRun: false,
    isCatchUpRun: false,
    origin: 'manual',
    linkState: manualOnly ? 'manual_link' : 'verified',
    geoOptions: policy.geoOptions,
    enableAdjacent: policy.enableAdjacent,
  });

  const [savedJob] = await db
    .select()
    .from(jobs)
    .where(eq(jobs.id, ingested.jobId))
    .limit(1);

  return {
    ok: true as const,
    manualOnly,
    job: savedJob,
    wasInserted: ingested.wasInserted,
    isNew: ingested.isNew,
  };
}

export async function getRecentRunSummary() {
  return db.select().from(searchRuns).orderBy(desc(searchRuns.id)).limit(12);
}
