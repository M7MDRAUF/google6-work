import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  numeric,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sources = pgTable(
  'sources',
  {
    id: serial('id').primaryKey(),
    sourceKey: text('source_key').notNull().unique(),
    origin: text('origin').notNull(), // owner | v2 | v3 | discovered
    rawValue: text('raw_value').notNull(),
    lineNo: integer('line_no'),
    host: text('host').notNull(),
    patternKind: text('pattern_kind').notNull().default('exact'), // exact | wildcard | path
    atsFamily: text('ats_family').notNull().default('unknown'),
    tenant: text('tenant'),
    site: text('site'),
    endpointTemplate: text('endpoint_template'),
    accessMethod: text('access_method').notNull().default('manual'), // api | feed | jsonld | html | manual
    robotsState: text('robots_state').notNull().default('unchecked'),
    tosState: text('tos_state').notNull().default('unchecked'),
    complianceState: text('compliance_state').notNull().default('pending_review'),
    disposition: text('disposition').notNull().default('pending_probe'), // enabled | pending_probe | pending_key | manual | disabled | duplicate | typo | generic | family | unsupported | quarantined
    dispositionReason: text('disposition_reason'),
    duplicateOf: text('duplicate_of'),
    sourceBaselineEstablishedAt: timestamp('source_baseline_established_at', { withTimezone: true }),
    health: text('health').notNull().default('unknown'), // healthy | degraded | unhealthy | offline | unknown
    lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
    consecutiveFailures: integer('consecutive_failures').notNull().default(0),
    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }),
    robotsCheckedAt: timestamp('robots_checked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_sources_disposition').on(table.disposition),
    index('idx_sources_ats_family').on(table.atsFamily),
    index('idx_sources_host').on(table.host),
  ],
);

export const titleVariants = pgTable(
  'title_variants',
  {
    id: text('id').primaryKey(), // e.g., OWN-L002, V2-001, V3-F01-001
    origin: text('origin').notNull(), // owner | v2 | v3 | discovered
    lineNo: integer('line_no'),
    textRaw: text('text_raw').notNull(),
    textNormalized: text('text_normalized').notNull(),
    family: text('family').notNull(),
    expectedDecision: text('expected_decision').notNull(), // MATCH | MATCH_E | REVIEW | ADJ | INTERN | EXCLUDE
    active: boolean('active').notNull().default(true),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_title_variants_origin').on(table.origin),
    index('idx_title_variants_norm').on(table.textNormalized),
  ],
);

export const downtimeWindows = pgTable('downtime_windows', {
  id: serial('id').primaryKey(),
  gapStart: timestamp('gap_start', { withTimezone: true }).notNull(),
  gapEnd: timestamp('gap_end', { withTimezone: true }).notNull(),
  gapSeconds: integer('gap_seconds').notNull(),
  missedSlots: integer('missed_slots').notNull(),
  detectedAt: timestamp('detected_at', { withTimezone: true }).defaultNow().notNull(),
  detectionReason: text('detection_reason').notNull(), // startup | wake | offline | lease_recovery
  catchUpRunId: integer('catch_up_run_id'),
  recoveredNewCount: integer('recovered_new_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const searchRuns = pgTable(
  'search_runs',
  {
    id: serial('id').primaryKey(),
    kind: text('kind').notNull(), // baseline | scheduled | startup_catch_up | offline_catch_up | manual | source_onboarding
    trigger: text('trigger').notNull(),
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    state: text('state').notNull().default('queued'), // queued | running | succeeded | partial | failed | failed_offline | cancelled | interrupted
    heartbeatAt: timestamp('heartbeat_at', { withTimezone: true }).defaultNow().notNull(),
    sinceWatermark: timestamp('since_watermark', { withTimezone: true }),
    downtimeWindowId: integer('downtime_window_id').references(() => downtimeWindows.id),
    sourcesTotal: integer('sources_total').notNull().default(0),
    sourcesSucceeded: integer('sources_succeeded').notNull().default(0),
    sourcesFailed: integer('sources_failed').notNull().default(0),
    jobsRaw: integer('jobs_raw').notNull().default(0),
    jobsValid: integer('jobs_valid').notNull().default(0),
    jobsEligible: integer('jobs_eligible').notNull().default(0),
    jobsNew: integer('jobs_new').notNull().default(0),
    jobsDuplicate: integer('jobs_duplicate').notNull().default(0),
    jobsQuarantined: integer('jobs_quarantined').notNull().default(0),
    errorsTotal: integer('errors_total').notNull().default(0),
    rateLimitsTotal: integer('rate_limits_total').notNull().default(0),
    retriesScheduled: integer('retries_scheduled').notNull().default(0),
    notificationsAttempted: integer('notifications_attempted').notNull().default(0),
    notificationsDelivered: integer('notifications_delivered').notNull().default(0),
    isBaseline: boolean('is_baseline').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_search_runs_state').on(table.state)],
);

export const sourceAttempts = pgTable(
  'source_attempts',
  {
    id: serial('id').primaryKey(),
    runId: integer('run_id')
      .references(() => searchRuns.id, { onDelete: 'cascade' })
      .notNull(),
    sourceId: integer('source_id').references(() => sources.id),
    sourceHost: text('source_host').notNull(),
    attemptNo: integer('attempt_no').notNull().default(1),
    method: text('method').notNull().default('GET'),
    requestUrlRedacted: text('request_url_redacted').notNull(),
    finalUrlRedacted: text('final_url_redacted'),
    httpStatus: integer('http_status'),
    durationMs: integer('duration_ms').notNull().default(0),
    bytesDecoded: integer('bytes_decoded').notNull().default(0),
    contentType: text('content_type'),
    outcomeClass: text('outcome_class').notNull(),
    retryable: boolean('retryable').notNull().default(false),
    retryAt: timestamp('retry_at', { withTimezone: true }),
    jobsFound: integer('jobs_found').notNull().default(0),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_source_attempts_run').on(table.runId),
    index('idx_source_attempts_outcome').on(table.outcomeClass),
  ],
);

export const rateLimitEvents = pgTable(
  'rate_limit_events',
  {
    id: serial('id').primaryKey(),
    attemptId: integer('attempt_id').references(() => sourceAttempts.id, { onDelete: 'cascade' }),
    runId: integer('run_id').references(() => searchRuns.id, { onDelete: 'cascade' }),
    host: text('host').notNull(),
    urlRedacted: text('url_redacted').notNull(),
    httpStatus: integer('http_status').notNull().default(429),
    retryAfterRaw: text('retry_after_raw'),
    retryAfterKind: text('retry_after_kind').notNull().default('absent'), // seconds | http_date | absent | invalid
    retryAfterMs: integer('retry_after_ms'),
    policyFloorMs: integer('policy_floor_ms').notNull().default(5000),
    computedDelayMs: integer('computed_delay_ms').notNull(),
    jitterMs: integer('jitter_ms').notNull().default(0),
    scheduledRetryAt: timestamp('scheduled_retry_at', { withTimezone: true }).notNull(),
    attemptNo: integer('attempt_no').notNull().default(1),
    terminalDisposition: text('terminal_disposition').notNull().default('RETRY_SCHEDULED'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_rate_limit_host').on(table.host)],
);

export const jobs = pgTable(
  'jobs',
  {
    id: serial('id').primaryKey(),
    identityKey: text('identity_key').notNull().unique(),
    sourceId: integer('source_id').references(() => sources.id),
    sourceHost: text('source_host').notNull(),
    atsFamily: text('ats_family').notNull(),
    nativeId: text('native_id'),
    requisitionId: text('requisition_id'),
    canonicalUrl: text('canonical_url').notNull(),
    detailUrl: text('detail_url').notNull(),
    applyUrl: text('apply_url'),
    company: text('company').notNull(),
    companyNormalized: text('company_normalized').notNull(),
    titleRaw: text('title_raw').notNull(),
    titleNormalized: text('title_normalized').notNull(),
    locationsRaw: jsonb('locations_raw').$type<string[]>().notNull().default([]),
    workplaceType: text('workplace_type').notNull().default('unknown'), // onsite | hybrid | remote | unknown
    employmentType: text('employment_type').notNull().default('unknown'), // full_time | part_time | contract | contract_to_hire | temporary | seasonal | internship | unknown
    descriptionText: text('description_text').notNull().default(''),
    compensationMin: numeric('compensation_min'),
    compensationMax: numeric('compensation_max'),
    compensationCurrency: text('compensation_currency'),
    compensationPeriod: text('compensation_period'), // hour | day | week | month | year
    compensationRaw: text('compensation_raw'),
    compensationSource: text('compensation_source'),
    payRangeMissing: boolean('pay_range_missing').notNull().default(false),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    postedAtRaw: text('posted_at_raw'),
    postedAtSource: text('posted_at_source'),
    postedAtConfidence: text('posted_at_confidence').notNull().default('MISSING'), // HIGH | MEDIUM | LOW | MISSING
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).defaultNow().notNull(),
    firstSeenRunId: integer('first_seen_run_id').references(() => searchRuns.id),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    lastSeenRunId: integer('last_seen_run_id').references(() => searchRuns.id),
    seenCount: integer('seen_count').notNull().default(1),
    isBaseline: boolean('is_baseline').notNull().default(false),
    state: text('state').notNull().default('open'), // open | closed | reopened | tombstoned
    missingStreak: integer('missing_streak').notNull().default(0),
    staffingFlag: boolean('staffing_flag').notNull().default(false),
    staffingEvidence: text('staffing_evidence'),
    closingAt: timestamp('closing_at', { withTimezone: true }),
    origin: text('origin').notNull().default('polled'), // polled | manual | email_intake
    linkState: text('link_state').notNull().default('verified'), // verified | redirected_ok | generic_page | expired | soft_404 | blocked | unsafe | manual_link
    linkValidatedAt: timestamp('link_validated_at', { withTimezone: true }).defaultNow().notNull(),
    linkFinalUrl: text('link_final_url'),
    titleDecision: text('title_decision').notNull(), // MATCH | MATCH_E | REVIEW | ADJ | INTERN | EXCLUDE
    titleVariantId: text('title_variant_id'),
    titleFamily: text('title_family'),
    experienceDecision: text('experience_decision').notNull().default('NOT_STATED'),
    experienceMinYears: integer('experience_min_years'),
    experienceMaxYears: integer('experience_max_years'),
    experienceEvidence: text('experience_evidence'),
    geographyClass: text('geography_class').notNull(), // EXACT_CITY | TRANSIT_CORRIDOR | NEAR_CITY | HYBRID_REGION | REMOTE_ELIGIBLE | OUTSIDE_REGION | UNKNOWN
    geographyPlace: text('geography_place'),
    corridorTags: jsonb('corridor_tags').$type<string[]>().notNull().default([]),
    eligibility: text('eligibility').notNull(), // MATCH | REVIEW | INTERN | EXCLUDE
    reasonCodes: jsonb('reason_codes').$type<string[]>().notNull().default([]),
    eligibilityFacts: jsonb('eligibility_facts')
      .$type<{
        citizenship: string;
        clearance: string;
        sponsorship: string;
        workAuthorization: string;
      }>()
      .notNull(),
    relevanceScore: integer('relevance_score').notNull().default(0),
    relevanceComponents: jsonb('relevance_components')
      .$type<{
        title: number;
        geography: number;
        dateConfidence: number;
        experience: number;
        watch: number;
      }>()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_jobs_eligibility').on(table.eligibility),
    index('idx_jobs_geo_class').on(table.geographyClass),
    index('idx_jobs_company_norm').on(table.companyNormalized),
    index('idx_jobs_relevance').on(table.relevanceScore),
    index('idx_jobs_first_seen').on(table.firstSeenAt),
  ],
);

export const newJobEvents = pgTable(
  'new_job_events',
  {
    id: serial('id').primaryKey(),
    jobId: integer('job_id')
      .references(() => jobs.id, { onDelete: 'cascade' })
      .notNull()
      .unique(), // INV-02: Guarantees a job (even dateless) is shown as "new" at most once, ever.
    runId: integer('run_id').references(() => searchRuns.id),
    kind: text('kind').notNull().default('new'), // new | catch_up_new | newly_eligible
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_new_job_events_kind').on(table.kind)],
);

export const userJobState = pgTable(
  'user_job_state',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    jobId: integer('job_id')
      .references(() => jobs.id, { onDelete: 'cascade' })
      .notNull(),
    viewedAt: timestamp('viewed_at', { withTimezone: true }),
    dismissedAt: timestamp('dismissed_at', { withTimezone: true }),
    savedAt: timestamp('saved_at', { withTimezone: true }),
    appliedAt: timestamp('applied_at', { withTimezone: true }),
    applicationStatus: text('application_status'), // saved | applied | interviewing | offer | rejected | withdrawn
    applicationStatusAt: timestamp('application_status_at', { withTimezone: true }),
    note: text('note'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_user_job_state').on(table.userId, table.jobId)],
);

export const applicationEvents = pgTable('application_events', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  jobId: integer('job_id')
    .references(() => jobs.id, { onDelete: 'cascade' })
    .notNull(),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const schedulerState = pgTable('scheduler_state', {
  id: integer('id').primaryKey().default(1),
  cadenceSeconds: integer('cadence_seconds').notNull().default(7200),
  lastSuccessRunId: integer('last_success_run_id').references(() => searchRuns.id),
  lastSuccessStartedAt: timestamp('last_success_started_at', { withTimezone: true }),
  lastSuccessCompletedAt: timestamp('last_success_completed_at', { withTimezone: true }),
  lastTickAt: timestamp('last_tick_at', { withTimezone: true }).defaultNow().notNull(),
  paused: boolean('paused').notNull().default(false),
  pauseReason: text('pause_reason'),
  baselineEstablished: boolean('baseline_established').notNull().default(false),
  baselineRunId: integer('baseline_run_id').references(() => searchRuns.id),
  lastAcknowledgedEventId: integer('last_acknowledged_event_id').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const systemEvents = pgTable(
  'system_events',
  {
    id: serial('id').primaryKey(),
    runId: integer('run_id').references(() => searchRuns.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_system_events_run').on(table.runId)],
);

export const errorOccurrences = pgTable(
  'error_occurrences',
  {
    id: serial('id').primaryKey(),
    publicErrorId: text('public_error_id').notNull().unique(),
    code: text('code').notNull(),
    classification: text('classification').notNull(),
    runId: integer('run_id').references(() => searchRuns.id, { onDelete: 'cascade' }),
    sourceHost: text('source_host'),
    stage: text('stage').notNull(),
    messageSafe: text('message_safe').notNull(),
    retryable: boolean('retryable').notNull().default(false),
    retryAt: timestamp('retry_at', { withTimezone: true }),
    remediation: text('remediation'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_errors_run').on(table.runId)],
);

export const notificationOutbox = pgTable(
  'notification_outbox',
  {
    id: serial('id').primaryKey(),
    jobId: integer('job_id').references(() => jobs.id, { onDelete: 'cascade' }),
    runId: integer('run_id').references(() => searchRuns.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull().default('in_app'),
    destinationRef: text('destination_ref').notNull().default('inbox'),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    state: text('state').notNull().default('delivered'), // pending | sending | delivered | failed | suppressed
    isDigest: boolean('is_digest').notNull().default(false),
    attempts: integer('attempts').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_outbox_state').on(table.state)],
);

export const savedViews = pgTable('saved_views', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  filterState: jsonb('filter_state').$type<Record<string, string>>().notNull(),
  sort: text('sort').notNull().default('relevance_desc'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const companyRules = pgTable(
  'company_rules',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    companyName: text('company_name').notNull(),
    companyNormalized: text('company_normalized').notNull(),
    rule: text('rule').notNull(), // allow | block | watch
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_company_rule_user').on(table.userId, table.companyNormalized)],
);

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<unknown>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const settingsAudit = pgTable('settings_audit', {
  id: serial('id').primaryKey(),
  actor: text('actor').notNull(),
  settingKey: text('setting_key').notNull(),
  oldValue: jsonb('old_value').$type<unknown>(),
  newValue: jsonb('new_value').$type<unknown>(),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  jobStates: many(userJobState),
  savedViews: many(savedViews),
  companyRules: many(companyRules),
}));

export const jobsRelations = relations(jobs, ({ one, many }) => ({
  source: one(sources, { fields: [jobs.sourceId], references: [sources.id] }),
  newJobEvent: one(newJobEvents, { fields: [jobs.id], references: [newJobEvents.jobId] }),
  userStates: many(userJobState),
}));
