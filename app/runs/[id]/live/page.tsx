'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, LogIn, RefreshCw } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import {
  formatDurationMs,
  formatPacific,
  runStateTextClass,
} from '@/components/ClientFormatters';

interface RunSnapshot {
  run: {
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
    jobsValid: number;
    jobsEligible: number;
    jobsNew: number;
    jobsDuplicate: number;
    errorsTotal: number;
    rateLimitsTotal: number;
    isBaseline: boolean;
  };
  attempts: Array<{
    id: number;
    sourceHost: string;
    httpStatus: number | null;
    durationMs: number;
    bytesDecoded: number;
    outcomeClass: string;
    jobsFound: number;
    requestUrlRedacted: string;
  }>;
  events: Array<{
    id: number;
    type: string;
    payload: Record<string, unknown>;
    createdAt: string;
  }>;
}

export default function LiveRunConsolePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [streamEvents, setStreamEvents] = useState<RunSnapshot['events']>([]);
  const [streamStatus, setStreamStatus] = useState<string>('idle');
  const [loading, setLoading] = useState(false);

  const loadSnapshot = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch(`/api/runs/${id}`);
      if (resp.ok) {
        const data: RunSnapshot = await resp.json();
        setSnapshot(data);
        setStreamEvents(data.events || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, authFetch, id]);

  // Connect to persisted SSE replay stream with Authorization Bearer header
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    let active = true;

    async function connectSse() {
      if (!active) return;
      setStreamStatus('connecting');
      try {
        const resp = await authFetch(`/api/runs/${id}/events`, {
          signal: controller.signal,
          headers: { Accept: 'text/event-stream' },
        });
        if (!resp.ok || !resp.body) {
          setStreamStatus('closed');
          return;
        }
        setStreamStatus('connected');
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const parsed = JSON.parse(dataLine.slice(6));
              if (parsed.id && parsed.type) {
                setStreamEvents((prev) =>
                  prev.some((e) => e.id === parsed.id) ? prev : [...prev, parsed],
                );
              }
            } catch {
              // ignore non-JSON frames
            }
          }
        }
        setStreamStatus('completed');
      } catch {
        if (active) setStreamStatus('closed');
      }
    }

    void Promise.resolve().then(() => {
      if (active) {
        void loadSnapshot();
        void connectSse();
      }
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, authFetch, id, loadSnapshot]);

  return (
    <WorkspaceShell
      title={`Live Run Console · #${id}`}
      subtitle="Persisted SSE event timeline and per-source HTTP attempt telemetry"
      primaryAction={
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/runs"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Runs</span>
          </Link>
          {user && (
            <button
              type="button"
              onClick={loadSnapshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          )}
        </div>
      }
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">Sign in to inspect run #{id}</h2>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0F4C5C] text-white text-sm font-medium hover:bg-[#0B3A47]"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : loading && !snapshot ? (
        <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading run snapshot…</span>
        </div>
      ) : !snapshot ? (
        <div className="p-8 text-center text-sm text-slate-500">Run #{id} not found.</div>
      ) : (
        <div className="space-y-6">
          {/* Top summary metrics */}
          <div
            role="status"
            aria-live="polite"
            className="grid grid-cols-2 lg:grid-cols-5 gap-4"
          >
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">Run State</div>
              <div className={`mt-1.5 text-lg font-mono ${runStateTextClass(snapshot.run.state)}`}>
                {snapshot.run.state}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {snapshot.run.kind} · stream {streamStatus}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">Boards</div>
              <div className="mt-1.5 text-lg font-mono tabular-nums font-semibold text-slate-900">
                {snapshot.run.sourcesSucceeded}/{snapshot.run.sourcesTotal}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {snapshot.run.sourcesFailed} failed
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">Raw Postings</div>
              <div className="mt-1.5 text-lg font-mono tabular-nums font-semibold text-slate-900">
                {snapshot.run.jobsRaw}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {snapshot.run.jobsEligible} Puget Sound eligible
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">New Jobs</div>
              <div className="mt-1.5 text-lg font-mono tabular-nums font-semibold text-emerald-700">
                {snapshot.run.jobsNew}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {snapshot.run.isBaseline
                  ? 'Baseline run (0 new emitted)'
                  : `${snapshot.run.jobsDuplicate} duplicates suppressed`}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">
                Rate Limits / Errors
              </div>
              <div className="mt-1.5 text-lg font-mono tabular-nums font-semibold text-slate-900">
                {snapshot.run.rateLimitsTotal} / {snapshot.run.errorsTotal}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {formatPacific(snapshot.run.startedAt)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Per-source HTTP attempts */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Per-Source HTTP Attempts ({snapshot.attempts.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Host</th>
                      <th className="py-2.5 px-4">HTTP / Class</th>
                      <th className="py-2.5 px-4">Jobs</th>
                      <th className="py-2.5 px-4 text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.attempts.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-4 font-mono text-slate-800 max-w-[220px] truncate">
                          <div>{a.sourceHost}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {a.requestUrlRedacted}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono">
                          <span
                            className={
                              a.outcomeClass === 'OK' || a.outcomeClass === 'LEGITIMATE_ZERO'
                                ? 'text-emerald-700 font-semibold'
                                : 'text-red-700 font-semibold'
                            }
                          >
                            {a.httpStatus ?? 'ERR'} · {a.outcomeClass}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">
                          {a.jobsFound}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                          {formatDurationMs(a.durationMs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Persisted SSE Event Log */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Persisted Event Stream ({streamEvents.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto font-mono text-[11px]">
                {streamEvents.map((ev) => (
                  <div key={ev.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-slate-400 mr-2">#{ev.id}</span>
                      <span className="font-semibold text-[#0F4C5C]">{ev.type}</span>
                      <div className="text-slate-600 mt-0.5 break-all">
                        {JSON.stringify(ev.payload)}
                      </div>
                    </div>
                    <span className="text-slate-400 shrink-0 tabular-nums">
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
