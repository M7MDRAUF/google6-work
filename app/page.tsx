'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Clock,
  ExternalLink,
  History,
  Loader2,
  LogIn,
  Play,
  RefreshCw,
  ShieldCheck,
  Train,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import {
  eligibilityTextClass,
  formatPacific,
  runStateTextClass,
} from '@/components/ClientFormatters';
import { parseOwnerSourceCorpus, parseOwnerTitleCorpus } from '@/lib/corpus';
import { VERIFIED_PUBLIC_ATS_BOARDS } from '@/lib/owner-corpus-raw';
import { getGeographyCorpusSummary } from '@/lib/geography';
import { HighThinkingPanel } from '@/components/HighThinkingPanel';

interface OverviewResponse {
  metrics: {
    totalJobs: number;
    matchJobs: number;
    reviewJobs: number;
    internJobs: number;
    totalNewEvents: number;
    unseenSinceLastVisit: number;
    totalSources: number;
    enabledSources: number;
    manualSources: number;
    titleVariantsTotal: number;
    rateLimitsTotal: number;
    errorsTotal: number;
    trackedJobs: number;
  };
  scheduler: {
    cadenceSeconds: number;
    paused: boolean;
    baselineEstablished: boolean;
    lastSuccessCompletedAt: string | null;
    lastTickAt: string;
  } | null;
  catchUp: {
    needsCatchUp: boolean;
    gapSeconds: number;
    missedSlots: number;
  };
  recentRuns: Array<{
    id: number;
    kind: string;
    state: string;
    startedAt: string;
    completedAt: string | null;
    sourcesSucceeded: number;
    sourcesTotal: number;
    jobsRaw: number;
    jobsEligible: number;
    jobsNew: number;
    isBaseline: boolean;
  }>;
  recentDowntime: Array<{
    id: number;
    gapStart: string;
    gapEnd: string;
    gapSeconds: number;
    missedSlots: number;
    detectionReason: string;
    recoveredNewCount: number;
  }>;
  recentNewJobs: Array<{
    eventId: number;
    eventKind: string;
    eventCreatedAt: string;
    job: {
      id: number;
      company: string;
      titleRaw: string;
      eligibility: string;
      geographyPlace: string | null;
      geographyClass: string;
      workplaceType: string;
      relevanceScore: number;
      detailUrl: string;
    };
  }>;
  recentNotifications: Array<{
    id: number;
    title: string;
    body: string;
    createdAt: string;
    isDigest: boolean;
  }>;
}

export default function OverviewPage() {
  const router = useRouter();
  const { user, loading: authLoading, signingIn, signInWithGoogle, authFetch } = useAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runningKind, setRunningKind] = useState<string | null>(null);

  // Deterministic local corpus accounting (available even before sign-in)
  const localCorpus = useMemo(() => {
    const titles = parseOwnerTitleCorpus();
    const sources = parseOwnerSourceCorpus();
    const geo = getGeographyCorpusSummary();
    return {
      ownerTitleLines: titles.totalLines,
      ownerTitleVariants: titles.variants.length,
      ownerSourceLines: sources.totalLines,
      ownerUniqueHosts: sources.uniqueHosts,
      verifiedPublicBoards: VERIFIED_PUBLIC_ATS_BOARDS.length,
      link1Stations: geo.link1StationsCount,
      link2Stations: geo.link2StationsCount,
      coreCities: geo.coreCitiesCount,
    };
  }, []);

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await authFetch('/api/overview');
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        setError(body.error || 'Unable to load workspace overview.');
      } else {
        setData(await resp.json());
      }
    } catch {
      setError('Failed to connect to workspace overview.');
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadOverview();
    });
    return () => {
      active = false;
    };
  }, [user, loadOverview]);

  const triggerRun = async (
    kind: 'baseline' | 'manual' | 'startup_catch_up',
    simulatedGapSeconds?: number,
  ) => {
    if (!user) return;
    setRunningKind(kind);
    setError(null);
    try {
      const resp = await authFetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          trigger: kind === 'startup_catch_up' ? 'ui_downtime_drill' : 'ui_overview',
          maxBoards: 12,
          simulatedGapSeconds,
        }),
      });
      const payload = await resp.json();
      if (!resp.ok) {
        setError(payload.error || 'Discovery run failed.');
      } else {
        await loadOverview();
        if (payload.run?.id) {
          router.push(`/runs/${payload.run.id}/live`);
        }
      }
    } catch {
      setError('Could not trigger discovery run.');
    } finally {
      setRunningKind(null);
    }
  };

  return (
    <WorkspaceShell
      title="Overview"
      subtitle="Greater Seattle & Puget Sound early-career technology job radar"
      primaryAction={
        user ? (
          <button
            type="button"
            onClick={() =>
              triggerRun(data?.scheduler?.baselineEstablished ? 'manual' : 'baseline')
            }
            disabled={runningKind !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {runningKind ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>
              {runningKind
                ? 'Running scan…'
                : data?.scheduler?.baselineEstablished
                  ? 'Run Discovery Now'
                  : 'Run Initial Baseline'}
            </span>
          </button>
        ) : (
          <Link
            href="/taxonomy"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Test Classifiers</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )
      }
    >
      <div className="space-y-6">
        {/* Hero / Workspace Operational Banner */}
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-medium text-[#0F4C5C] uppercase tracking-wider">
                King · Snohomish · Pierce · Kitsap · Link 1 &amp; 2 Line Crosslake
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold text-slate-900">
                Early-Career Software &amp; Tech Discovery for Greater Seattle
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Tracks verified public employer ATS boards on a durable two-hour cadence with
                coalesced downtime catch-up, strict seen-set deduplication, verbatim eligibility
                fact extraction, and high-thinking strategy analysis.
              </p>
            </div>

            {!authLoading && !user ? (
              <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#0F4C5C] text-white text-sm font-medium hover:bg-[#0B3A47] transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{signingIn ? 'Signing in…' : 'Sign in with Google to Start'}</span>
                </button>
                <p className="text-xs text-slate-500 text-center lg:text-left">
                  Unlocks Cloud SQL persistence, live ATS scans &amp; deep analysis
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => triggerRun('manual')}
                  disabled={runningKind !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Manual Scan</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerRun('startup_catch_up', 18000)}
                  disabled={runningKind !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>5-Hour Catch-Up Drill</span>
                </button>
                <Link
                  href="/jobs/add"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <span>Add Job by URL</span>
                </Link>
              </div>
            )}
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* KPI Metric Strip */}
        <section aria-label="Workspace Metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">
              {user ? 'Eligible Puget Sound Jobs' : 'Owner Title Corpus'}
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {user
                ? loading
                  ? '—'
                  : (data?.metrics.matchJobs ?? 0) + (data?.metrics.reviewJobs ?? 0)
                : localCorpus.ownerTitleVariants}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">
              {user
                ? `${data?.metrics.matchJobs ?? 0} Match · ${data?.metrics.reviewJobs ?? 0} Review · ${data?.metrics.internJobs ?? 0} Intern`
                : `${localCorpus.ownerTitleLines} raw lines accounted · +62 V2`}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">
              {user ? 'New Since Last Visit' : 'Owner Source Registry'}
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {user
                ? loading
                  ? '—'
                  : data?.metrics.unseenSinceLastVisit ?? 0
                : localCorpus.ownerSourceLines}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">
              {user
                ? `${data?.metrics.totalNewEvents ?? 0} lifetime new events`
                : `${localCorpus.ownerUniqueHosts} unique hosts · ${localCorpus.verifiedPublicBoards} live ATS boards`}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">
              {user ? 'Verified Live ATS Boards' : 'Puget Sound Rail & Cities'}
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {user
                ? loading
                  ? '—'
                  : data?.metrics.enabledSources ?? 0
                : localCorpus.link1Stations + localCorpus.link2Stations}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">
              {user
                ? `${data?.metrics.totalSources ?? 0} total registered · ${data?.metrics.manualSources ?? 0} manual`
                : `${localCorpus.link1Stations} Link 1 + ${localCorpus.link2Stations} Link 2 Crosslake · ${localCorpus.coreCities} cities`}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">
              {user ? 'Tracked Applications' : 'Cadence Policy'}
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {user ? (loading ? '—' : data?.metrics.trackedJobs ?? 0) : '2h'}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">
              {user
                ? `${data?.metrics.rateLimitsTotal ?? 0} rate limits · ${data?.metrics.errorsTotal ?? 0} errors`
                : '7200s UTC · Coalesced downtime catch-up'}
            </div>
          </div>
        </section>

        {/* Signed-in live tables OR Signed-out deterministic readiness cards */}
        {user ? (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Recent New Jobs */}
            <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Recent Newly Discovered Roles
                  </h3>
                  <p className="text-xs text-slate-500">
                    Seen-set deduplicated · Baseline runs emit 0 new notifications
                  </p>
                </div>
                <Link
                  href="/jobs?tab=new"
                  className="text-xs font-medium text-[#0F4C5C] hover:underline whitespace-nowrap"
                >
                  Open Jobs Explorer
                </Link>
              </div>

              {loading ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Loading discovered jobs…
                </div>
              ) : !data || data.recentNewJobs.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-800">
                    No newly discovered post-baseline roles yet
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Run your Initial Baseline to index currently open Puget Sound roles without
                    notification floods, then run a Manual Scan or Add Job by URL to see new-job
                    alerts appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {data.recentNewJobs.map((item) => (
                    <div
                      key={item.eventId}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                          <span className="truncate">{item.job.titleRaw}</span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium text-slate-700">{item.job.company}</span>
                          <span>·</span>
                          <span>{item.job.geographyPlace || item.job.geographyClass}</span>
                          <span>·</span>
                          <span className="capitalize">{item.job.workplaceType}</span>
                          <span>·</span>
                          <span className={eligibilityTextClass(item.job.eligibility)}>
                            {item.job.eligibility}
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            Score {item.job.relevanceScore}
                          </span>
                        </div>
                      </div>
                      <a
                        href={item.job.detailUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C5C] hover:underline shrink-0 whitespace-nowrap"
                      >
                        <span>Official Post</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Runs & Scheduler */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Recent Search Runs</h3>
                  <p className="text-xs text-slate-500">
                    {data?.scheduler?.baselineEstablished
                      ? `Baseline established · ${Math.round((data.scheduler.cadenceSeconds || 7200) / 3600)}h cadence`
                      : 'Baseline not yet established'}
                  </p>
                </div>
                <Link
                  href="/runs"
                  className="text-xs font-medium text-[#0F4C5C] hover:underline whitespace-nowrap"
                >
                  All Runs
                </Link>
              </div>

              {loading ? (
                <div className="p-6 text-center text-sm text-slate-500">Loading runs…</div>
              ) : !data || data.recentRuns.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No runs recorded yet. Click &ldquo;Run Initial Baseline&rdquo; above to scan the 12
                  verified public ATS boards.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 flex-1">
                  {data.recentRuns.map((run) => (
                    <Link
                      key={run.id}
                      href={`/runs/${run.id}/live`}
                      className="block px-5 py-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-medium text-slate-900">
                          Run #{run.id} · {run.kind}
                        </span>
                        <span className={runStateTextClass(run.state)}>{run.state}</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500 flex items-center justify-between gap-2">
                        <span className="font-mono tabular-nums">
                          {run.sourcesSucceeded}/{run.sourcesTotal} boards · {run.jobsEligible} eligible ·{' '}
                          {run.jobsNew} new
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {formatPacific(run.startedAt)}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#0F4C5C]">
                <Train className="w-4 h-4" />
                <h3 className="text-sm font-semibold text-slate-900">
                  2026 Puget Sound Transit Corpus
                </h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Includes all {localCorpus.link1Stations} Link 1 Line stations (Pinehurst &amp;
                Federal Way), {localCorpus.link2Stations} Link 2 Line Crosslake stations (Judkins
                Park, Mercer Island, Bellevue, Redmond), Sounder N/S, Swift BRT, and strict
                Washington D.C. false-positive guards.
              </p>
              <Link
                href="/taxonomy"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C5C] hover:underline pt-1"
              >
                <span>Open Live Location &amp; Title Tester</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#0F4C5C]">
                <ShieldCheck className="w-4 h-4" />
                <h3 className="text-sm font-semibold text-slate-900">
                  100% Owner Corpus Accounting
                </h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                All 105 lines of your title corpus and all 395 lines of your source registry
                (including 29 duplicates, 19 wildcards, 9 www/apex pairs, and manual-only hosts) are
                indexed alongside 12 live public ATS boards.
              </p>
              <Link
                href="/sources"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C5C] hover:underline pt-1"
              >
                <span>Inspect Source Registry</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#0F4C5C]">
                <Clock className="w-4 h-4" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Durable Cadence &amp; Recovery
                </h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Two-hour UTC scheduling with automatic coalesced downtime catch-up (e.g. a 5-hour
                outage runs 1 catch-up scan), persisted 429 Retry-After audit logs, and zero
                inference of absent pay, dates, or sponsorship.
              </p>
              <Link
                href="/scheduler"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C5C] hover:underline pt-1"
              >
                <span>Inspect Scheduler &amp; Strategy</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* High-Thinking Market Strategy Console */}
        <HighThinkingPanel mode="portfolio_strategy" />
      </div>
    </WorkspaceShell>
  );
}
