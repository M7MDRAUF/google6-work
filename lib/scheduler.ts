// Durable Two-Hour Scheduler, Watermarks & Downtime Catch-Up Engine (Prompt_V3 §16)

export const DEFAULT_CADENCE_SECONDS = 7200; // 2 hours
export const WATERMARK_OVERLAP_SECONDS = 900; // 15 minutes overlap for clock skew
export const DOWNTIME_GRACE_SECONDS = 300; // 5 minutes grace before recording downtime window

export interface SchedulerEvaluationInput {
  nowUtcMs: number;
  cadenceSeconds?: number;
  lastSuccessStartedAtMs: number | null;
  lastSuccessCompletedAtMs: number | null;
  lastTickAtMs: number | null;
  activeRunExists: boolean;
  paused: boolean;
  trigger: 'startup' | 'tick' | 'wake' | 'offline_recovery';
}

export interface SchedulerEvaluationResult {
  action: 'NONE' | 'ENQUEUE_SCHEDULED' | 'ENQUEUE_CATCH_UP' | 'REUSE_ACTIVE';
  runKind?: 'scheduled' | 'startup_catch_up' | 'offline_catch_up';
  recordDowntimeWindow: boolean;
  gapSeconds: number;
  missedSlots: number;
  sinceWatermarkMs: number | null;
  nextDueAtMs: number;
  reason: string;
}

export function evaluateSchedulerTick(input: SchedulerEvaluationInput): SchedulerEvaluationResult {
  const cadenceSec = input.cadenceSeconds ?? DEFAULT_CADENCE_SECONDS;
  const cadenceMs = cadenceSec * 1000;

  if (input.paused) {
    return {
      action: 'NONE',
      recordDowntimeWindow: false,
      gapSeconds: 0,
      missedSlots: 0,
      sinceWatermarkMs: null,
      nextDueAtMs: input.nowUtcMs + cadenceMs,
      reason: 'Scheduler is paused by owner',
    };
  }

  if (input.activeRunExists) {
    return {
      action: 'REUSE_ACTIVE',
      recordDowntimeWindow: false,
      gapSeconds: 0,
      missedSlots: 0,
      sinceWatermarkMs: null,
      nextDueAtMs: input.nowUtcMs + cadenceMs,
      reason: 'Active run already queued or running (INV-05)',
    };
  }

  if (input.lastSuccessStartedAtMs === null) {
    return {
      action: 'ENQUEUE_SCHEDULED',
      runKind: 'scheduled',
      recordDowntimeWindow: false,
      gapSeconds: 0,
      missedSlots: 0,
      sinceWatermarkMs: null,
      nextDueAtMs: input.nowUtcMs,
      reason: 'No previous successful run recorded; ready for initial activation run',
    };
  }

  // Clamp negative clock skew (§16.8 DR-10)
  const rawGapMs = input.nowUtcMs - input.lastSuccessStartedAtMs;
  const gapMs = Math.max(0, rawGapMs);
  const gapSeconds = Math.floor(gapMs / 1000);
  const nextDueAtMs = input.lastSuccessStartedAtMs + cadenceMs;

  if (gapSeconds < cadenceSec) {
    return {
      action: 'NONE',
      recordDowntimeWindow: false,
      gapSeconds,
      missedSlots: 0,
      sinceWatermarkMs: input.lastSuccessStartedAtMs - WATERMARK_OVERLAP_SECONDS * 1000,
      nextDueAtMs,
      reason: `Within two-hour cadence window (${gapSeconds}s elapsed < ${cadenceSec}s)`,
    };
  }

  const missedSlots = Math.floor(gapSeconds / cadenceSec);
  const isDowntimeGap = gapSeconds > cadenceSec + DOWNTIME_GRACE_SECONDS;
  const sinceWatermarkMs = input.lastSuccessStartedAtMs - WATERMARK_OVERLAP_SECONDS * 1000;

  if (input.trigger === 'offline_recovery') {
    return {
      action: 'ENQUEUE_CATCH_UP',
      runKind: 'offline_catch_up',
      recordDowntimeWindow: true,
      gapSeconds,
      missedSlots: Math.max(1, missedSlots),
      sinceWatermarkMs,
      nextDueAtMs: input.nowUtcMs,
      reason: `Internet connectivity restored after ${Math.round(gapSeconds / 60)} min outage; coalescing into one offline_catch_up run`,
    };
  }

  if (isDowntimeGap || input.trigger === 'wake') {
    return {
      action: 'ENQUEUE_CATCH_UP',
      runKind: 'startup_catch_up',
      recordDowntimeWindow: true,
      gapSeconds,
      missedSlots: Math.max(1, missedSlots),
      sinceWatermarkMs,
      nextDueAtMs: input.nowUtcMs,
      reason: `Detected ${Math.floor(gapSeconds / 3600)}h ${Math.floor((gapSeconds % 3600) / 60)}m missed window (${missedSlots} missed slots); coalesced into 1 startup_catch_up run`,
    };
  }

  return {
    action: 'ENQUEUE_SCHEDULED',
    runKind: 'scheduled',
    recordDowntimeWindow: false,
    gapSeconds,
    missedSlots: 1,
    sinceWatermarkMs,
    nextDueAtMs: input.nowUtcMs,
    reason: 'Two-hour cadence elapsed; enqueuing scheduled run',
  };
}

export function classifyRunCompletion(params: {
  sourcesAttempted: number;
  sourcesSucceeded: number;
  networkFailures: number;
  connectivityProbeFailed: boolean;
}): {
  runState: 'succeeded' | 'partial' | 'failed' | 'failed_offline';
  advanceCadenceWatermark: boolean;
  tripCircuitBreakers: boolean;
} {
  const { sourcesAttempted, sourcesSucceeded, networkFailures, connectivityProbeFailed } = params;

  if (sourcesAttempted > 0 && networkFailures / sourcesAttempted >= 0.8 && connectivityProbeFailed) {
    return {
      runState: 'failed_offline',
      advanceCadenceWatermark: false,
      tripCircuitBreakers: false, // §16.3 step 9: outage never trips per-host circuit breakers
    };
  }

  if (sourcesAttempted > 0 && sourcesSucceeded === sourcesAttempted) {
    return {
      runState: 'succeeded',
      advanceCadenceWatermark: true,
      tripCircuitBreakers: true,
    };
  }

  if (sourcesSucceeded > 0) {
    return {
      runState: 'partial',
      advanceCadenceWatermark: true, // §16.3 step 7: partial runs advance cadence; failed sources keep their own per-source watermark
      tripCircuitBreakers: true,
    };
  }

  return {
    runState: 'failed',
    advanceCadenceWatermark: false,
    tripCircuitBreakers: true,
  };
}

export function formatPacificTime(dateInput: Date | string | number | null | undefined): string {
  if (!dateInput) return 'Never';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(d);
}

export function evaluateCatchUpNeed(params: {
  lastSuccessAt: Date | null;
  now: Date;
  cadenceSeconds?: number;
  paused?: boolean;
}) {
  const res = evaluateSchedulerTick({
    nowUtcMs: params.now.getTime(),
    cadenceSeconds: params.cadenceSeconds ?? DEFAULT_CADENCE_SECONDS,
    lastSuccessStartedAtMs: params.lastSuccessAt ? params.lastSuccessAt.getTime() : null,
    lastSuccessCompletedAtMs: params.lastSuccessAt ? params.lastSuccessAt.getTime() : null,
    lastTickAtMs: params.now.getTime(),
    activeRunExists: false,
    paused: params.paused ?? false,
    trigger: 'tick',
  });
  return {
    needsCatchUp: res.action === 'ENQUEUE_CATCH_UP' || res.action === 'ENQUEUE_SCHEDULED',
    action: res.action,
    gapSeconds: res.gapSeconds,
    missedSlots: res.missedSlots,
    nextDueAt: new Date(res.nextDueAtMs).toISOString(),
    reason: res.reason,
  };
}

