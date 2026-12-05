'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, LogIn, Play } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { formatPacific, runStateTextClass } from '@/components/ClientFormatters';

interface SearchRunRow {
  id: number;
  kind: string;
  trigger: string;
  state: string;
  startedAt: string;
  completedAt: string | null;
  sourcesTotal: number;
  sourcesSucceeded: number;
  sourcesFailed: number;
  jobsRaw: number;
  jobsEligible: number;
  jobsNew: number;
  jobsDuplicate: number;
  errorsTotal: number;
  rateLimitsTotal: number;
  isBaseline: boolean;
}

export default function RunsPage() {
  const router = useRouter();
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [runs, setRuns] = useState<SearchRunRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch('/api/runs');
      if (resp.ok) {
        const data = await resp.json();
        setRuns(data.runs || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadRuns();
    });
    return () => {
      active = false;
    };
  }, [user, loadRuns]);

  const startRun = async (kind: 'baseline' | 'manual') => {
    setStarting(true);
    setError(null);
    try {
      const resp = await authFetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, trigger: 'ui_runs_page', maxBoards: 12 }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Failed to start run.');
      } else if (data.run?.id) {
        router.push(`/runs/${data.run.id}/live`);
      }
    } catch {
      setError('Could not connect to runs API.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <WorkspaceShell
      title="Search Runs"
      subtitle="Full discovery run history, source completion ratios, and live SSE console links"
      primaryAction={
        user ? (
          <button
            type="button"
            disabled={starting}
            onClick={() => startRun('manual')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] disabled:opacity-60 whitespace-nowrap"
          >
            {starting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>{starting ? 'Scanning boards…' : 'Start Manual Run'}</span>
          </button>
        ) : undefined
      }
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">Sign in to inspect search runs</h2>
          <p className="text-sm text-slate-600">
            Every discovery run records per-source HTTP attempts, rate limits, qualification counts,
            and live replayable events in Cloud SQL.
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
        <div className="space-y-4">
          {error && (
            <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            {loading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading run history…</span>
              </div>
            ) : runs.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-medium text-slate-800">No search runs recorded yet</p>
                <p className="text-xs text-slate-500">
                  Run your first baseline scan to index open roles across the 12 verified public ATS
                  boards without emitting initial notification spam.
                </p>
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => startRun('baseline')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47]"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Initial Baseline</span>
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Run</th>
                    <th className="py-3 px-4">State</th>
                    <th className="py-3 px-4">Started (Pacific)</th>
                    <th className="py-3 px-4">Boards</th>
                    <th className="py-3 px-4">Funnel (Raw / Eligible / New / Dup)</th>
                    <th className="py-3 px-4">429 / Errors</th>
                    <th className="py-3 px-4 text-right">Console</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {runs.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-semibold text-slate-900">
                          #{r.id} · {r.kind}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.isBaseline ? 'Baseline (0 notifications)' : r.trigger}
                        </div>
                      </td>
                      <td className={`py-3.5 px-4 ${runStateTextClass(r.state)}`}>{r.state}</td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600">
                        {formatPacific(r.startedAt)}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-800">
                        {r.sourcesSucceeded}/{r.sourcesTotal} ok
                        {r.sourcesFailed > 0 && (
                          <span className="text-red-700"> · {r.sourcesFailed} fail</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-800">
                        {r.jobsRaw} / {r.jobsEligible} /{' '}
                        <span className="text-emerald-700 font-semibold">{r.jobsNew}</span> /{' '}
                        {r.jobsDuplicate}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600">
                        {r.rateLimitsTotal} / {r.errorsTotal}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          href={`/runs/${r.id}/live`}
                          className="inline-flex items-center gap-1 text-[#0F4C5C] hover:underline font-medium"
                        >
                          <span>Inspect</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
