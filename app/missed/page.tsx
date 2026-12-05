'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCheck,
  ExternalLink,
  History,
  Loader2,
  LogIn,
  WifiOff,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { formatPacific } from '@/components/ClientFormatters';

interface MissedResponse {
  lastAcknowledgedEventId: number;
  downtimeWindows: Array<{
    id: number;
    gapStart: string;
    gapEnd: string;
    gapSeconds: number;
    missedSlots: number;
    detectionReason: string;
    catchUpRunId: number | null;
    recoveredNewCount: number;
  }>;
  catchUpJobs: Array<{
    eventId: number;
    kind: string;
    eventCreatedAt: string;
    runId: number | null;
    job: {
      id: number;
      company: string;
      titleRaw: string;
      geographyPlace: string | null;
      geographyClass: string;
      detailUrl: string;
    };
  }>;
  sinceLastVisit: Array<{
    eventId: number;
    kind: string;
    eventCreatedAt: string;
    job: {
      id: number;
      company: string;
      titleRaw: string;
      geographyPlace: string | null;
      geographyClass: string;
      detailUrl: string;
    };
  }>;
}

export default function MissedWhileOfflinePage() {
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [data, setData] = useState<MissedResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [drilling, setDrilling] = useState<string | null>(null);
  const [acknowledging, setAcknowledging] = useState(false);

  const loadMissed = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch('/api/missed');
      if (resp.ok) setData(await resp.json());
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadMissed();
    });
    return () => {
      active = false;
    };
  }, [user, loadMissed]);

  const runDrill = async (mode: '5h_catchup' | 'offline_outage') => {
    setDrilling(mode);
    try {
      await authFetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === '5h_catchup'
            ? {
                kind: 'startup_catch_up',
                trigger: 'ui_5h_downtime_drill',
                simulatedGapSeconds: 18000,
                maxBoards: 10,
              }
            : {
                kind: 'offline_catch_up',
                trigger: 'ui_offline_drill',
                simulateOffline: true,
              },
        ),
      });
      await loadMissed();
    } finally {
      setDrilling(null);
    }
  };

  const handleAcknowledge = async () => {
    setAcknowledging(true);
    try {
      await authFetch('/api/missed', { method: 'POST' });
      await loadMissed();
    } finally {
      setAcknowledging(false);
    }
  };

  return (
    <WorkspaceShell
      title="Missed While Offline"
      subtitle="Downtime catch-up windows, coalesced missed slots, and unseen roles since your last visit"
      primaryAction={
        user ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => runDrill('5h_catchup')}
              disabled={drilling !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] disabled:opacity-60 whitespace-nowrap"
            >
              {drilling === '5h_catchup' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <History className="w-3.5 h-3.5" />
              )}
              <span>5-Hour Downtime Drill</span>
            </button>
            <button
              type="button"
              onClick={() => runDrill('offline_outage')}
              disabled={drilling !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              {drilling === 'offline_outage' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              <span>Offline Outage Drill</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">
            Sign in to view downtime recovery &amp; unseen jobs
          </h2>
          <p className="text-sm text-slate-600">
            When the app or host is offline for multiple two-hour intervals, catch-up runs coalesce
            automatically into one run and surface every recovered job here.
          </p>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0F4C5C] text-white text-sm font-medium hover:bg-[#0B3A47]"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Since your last visit */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Since Your Last Visit ({data?.sinceLastVisit.length ?? 0})
                </h2>
                <p className="text-xs text-slate-500">
                  Explicit acknowledgment cursor — does not clear on passive page load
                </p>
              </div>
              <button
                type="button"
                disabled={acknowledging || !data || data.sinceLastVisit.length === 0}
                onClick={handleAcknowledge}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Mark All as Seen</span>
              </button>
            </div>

            {loading ? (
              <div className="p-6 text-center text-sm text-slate-500">Loading unseen events…</div>
            ) : !data || data.sinceLastVisit.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                You are all caught up — no unacknowledged new jobs since your last check-in.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 text-xs">
                {data.sinceLastVisit.map((ev) => (
                  <div
                    key={ev.eventId}
                    className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{ev.job.titleRaw}</div>
                      <div className="text-slate-500">
                        {ev.job.company} · {ev.job.geographyPlace || ev.job.geographyClass} ·{' '}
                        <span className="font-mono">{ev.kind}</span> ·{' '}
                        {formatPacific(ev.eventCreatedAt)}
                      </div>
                    </div>
                    <a
                      href={ev.job.detailUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#0F4C5C] hover:underline font-medium shrink-0"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Downtime Windows */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                Recorded Downtime &amp; Catch-Up Windows
              </h2>
              <p className="text-xs text-slate-500">
                Multi-slot gaps coalesce into a single catch-up run (DR-04 / DR-05)
              </p>
            </div>
            {!data || data.downtimeWindows.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No downtime windows recorded yet. Use &ldquo;5-Hour Downtime Drill&rdquo; above to
                verify coalesced 2-slot catch-up recovery.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Window</th>
                      <th className="py-3 px-4">Gap Duration</th>
                      <th className="py-3 px-4">Missed Slots</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4">Recovered New</th>
                      <th className="py-3 px-4 text-right">Catch-Up Run</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.downtimeWindows.map((dw) => (
                      <tr key={dw.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-slate-700">
                          {formatPacific(dw.gapStart)} → {formatPacific(dw.gapEnd)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-900">
                          {(dw.gapSeconds / 3600).toFixed(1)}h ({dw.gapSeconds}s)
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-amber-700 font-semibold">
                          {dw.missedSlots}
                        </td>
                        <td className="py-3 px-4 capitalize text-slate-700">
                          {dw.detectionReason}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-emerald-700 font-semibold">
                          {dw.recoveredNewCount}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {dw.catchUpRunId ? (
                            <Link
                              href={`/runs/${dw.catchUpRunId}/live`}
                              className="text-[#0F4C5C] hover:underline font-mono font-medium"
                            >
                              Run #{dw.catchUpRunId}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
