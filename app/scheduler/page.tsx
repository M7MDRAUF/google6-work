'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, LogIn, Pause, Play } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { HighThinkingPanel } from '@/components/HighThinkingPanel';
import { formatPacific } from '@/components/ClientFormatters';

interface SchedulerPayload {
  scheduler: {
    cadenceSeconds: number;
    paused: boolean;
    pauseReason: string | null;
    baselineEstablished: boolean;
    baselineRunId: number | null;
    lastSuccessRunId: number | null;
    lastSuccessCompletedAt: string | null;
    lastTickAt: string;
  };
  catchUp: {
    needsCatchUp: boolean;
    gapSeconds: number;
    missedSlots: number;
    nextDueAt: string | null;
  };
}

export default function SchedulerPage() {
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [data, setData] = useState<SchedulerPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cadenceHours, setCadenceHours] = useState(2);

  const loadScheduler = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch('/api/scheduler');
      if (resp.ok) {
        const body: SchedulerPayload = await resp.json();
        setData(body);
        setCadenceHours(Math.max(1, Math.round((body.scheduler?.cadenceSeconds || 7200) / 3600)));
      }
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadScheduler();
    });
    return () => {
      active = false;
    };
  }, [user, loadScheduler]);

  const updateScheduler = async (patch: { paused?: boolean; cadenceSeconds?: number }) => {
    setSaving(true);
    try {
      const resp = await authFetch('/api/scheduler', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (resp.ok) await loadScheduler();
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceShell
      title="Scheduler & Strategy"
      subtitle="Durable two-hour UTC cadence, DST-safe catch-up evaluation, and high-thinking market analysis"
    >
      <div className="space-y-6">
        {!authLoading && !user ? (
          <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Two-Hour Durable Cadence (7200s UTC · Pacific Display)
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Sign in with Google to pause/resume the durable Cloud SQL scheduler, adjust cadence,
                and inspect live catch-up watermarks.
              </p>
            </div>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : loading && !data ? (
          <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading scheduler state…</span>
          </div>
        ) : data ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Scheduler State</h2>
                  <p className="text-xs text-slate-500">
                    All cadence math runs in UTC (immune to PST/PDT 23-hour and 25-hour DST days)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => updateScheduler({ paused: !data.scheduler.paused })}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors ${
                    data.scheduler.paused
                      ? 'bg-[#0F4C5C] text-white hover:bg-[#0B3A47]'
                      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {data.scheduler.paused ? (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Resume Scheduler</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause Scheduler</span>
                    </>
                  )}
                </button>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-t border-slate-200 pt-4">
                <div>
                  <dt className="text-slate-500">Status</dt>
                  <dd
                    className={`mt-0.5 font-semibold ${
                      data.scheduler.paused
                        ? 'text-amber-700'
                        : data.catchUp.needsCatchUp
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {data.scheduler.paused
                      ? `Paused (${data.scheduler.pauseReason || 'Manual'})`
                      : data.catchUp.needsCatchUp
                        ? `Catch-up Due (${data.catchUp.missedSlots} missed slot${data.catchUp.missedSlots === 1 ? '' : 's'})`
                        : 'Healthy & Active'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Baseline Status</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">
                    {data.scheduler.baselineEstablished
                      ? `Established (Run #${data.scheduler.baselineRunId})`
                      : 'Pending initial baseline'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Last Full Successful Run</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">
                    {data.scheduler.lastSuccessCompletedAt
                      ? formatPacific(data.scheduler.lastSuccessCompletedAt)
                      : 'None yet'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Next Scheduled Due</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">
                    {data.catchUp.nextDueAt ? formatPacific(data.catchUp.nextDueAt) : 'Immediate'}
                  </dd>
                </div>
              </dl>

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Polling Cadence (hours)
                  </label>
                  <select
                    aria-label="Polling Cadence Hours"
                    value={cadenceHours}
                    onChange={(e) => setCadenceHours(Number(e.target.value))}
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value={1}>Every 1 hour (3600s)</option>
                    <option value={2}>Every 2 hours (7200s · Default)</option>
                    <option value={4}>Every 4 hours (14400s)</option>
                    <option value={6}>Every 6 hours (21600s)</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => updateScheduler({ cadenceSeconds: cadenceHours * 3600 })}
                  className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Save Cadence
                </button>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3 text-xs text-slate-600">
              <h3 className="text-sm font-semibold text-slate-900">Recovery Guarantees</h3>
              <ul className="space-y-2 list-disc pl-4">
                <li>
                  <strong className="text-slate-800">Coalesced Catch-Up:</strong> A 5-hour outage
                  records 2 missed slots and runs exactly 1 catch-up pass (no replay storm).
                </li>
                <li>
                  <strong className="text-slate-800">Partial Run Watermark:</strong> Partial runs
                  advance only succeeding boards&apos; watermarks while failed boards retry next.
                </li>
                <li>
                  <strong className="text-slate-800">Offline Protection:</strong> Loss of internet
                  is marked <span className="font-mono">failed_offline</span> without tripping
                  per-source circuit breakers.
                </li>
              </ul>
            </section>
          </div>
        ) : null}

        <HighThinkingPanel
          mode="custom_query"
          defaultPrompt="Given Seattle, Bellevue, Redmond, and Link 1 & 2 Line Crosslake corridors, compare the strongest early-career engineering roles currently indexed and outline a concrete interview preparation roadmap."
        />
      </div>
    </WorkspaceShell>
  );
}
