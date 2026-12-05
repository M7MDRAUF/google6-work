'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Loader2, LogIn } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import {
  downloadAuthenticatedFile,
  formatDurationMs,
  formatPacific,
} from '@/components/ClientFormatters';

interface RateLimitRow {
  id: number;
  host: string;
  urlRedacted: string;
  httpStatus: number;
  retryAfterRaw: string | null;
  retryAfterKind: string;
  retryAfterMs: number | null;
  policyFloorMs: number;
  computedDelayMs: number;
  jitterMs: number;
  scheduledRetryAt: string;
  attemptNo: number;
  terminalDisposition: string;
  createdAt: string;
}

export default function RateLimitsPage() {
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [events, setEvents] = useState<RateLimitRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadEvents = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch('/api/rate-limits');
      if (resp.ok) {
        const data = await resp.json();
        setEvents(data.events || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadEvents();
    });
    return () => {
      active = false;
    };
  }, [user, loadEvents]);

  return (
    <WorkspaceShell
      title="Rate Limits (HTTP 429)"
      subtitle="Persisted-before-retry 429 audit log with Retry-After parsing, floor, and full-jitter backoff"
      primaryAction={
        user ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                downloadAuthenticatedFile(
                  authFetch,
                  '/api/rate-limits?format=csv',
                  'rate-limit-events.csv',
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">
            Sign in to view HTTP 429 audit logs
          </h2>
          <p className="text-sm text-slate-600">
            Every rate-limit response is persisted to Cloud SQL before any retry is scheduled.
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
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          {loading ? (
            <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading rate-limit events…</span>
            </div>
          ) : events.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-800">Zero HTTP 429 events recorded</p>
              <p className="text-xs text-slate-500">
                All polled ATS boards stayed within polite concurrency and per-host pacing limits.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Host &amp; Redacted URL</th>
                  <th className="py-3 px-4">Retry-After</th>
                  <th className="py-3 px-4">Delay / Jitter</th>
                  <th className="py-3 px-4">Scheduled Retry</th>
                  <th className="py-3 px-4">Disposition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {formatPacific(e.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <div className="text-slate-900 font-medium">{e.host}</div>
                      <div className="text-[11px] text-slate-400 max-w-xs truncate">
                        {e.urlRedacted}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {e.retryAfterRaw ?? 'Absent'} ({e.retryAfterKind})
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                      {formatDurationMs(e.computedDelayMs)} (+{formatDurationMs(e.jitterMs)} jitter)
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {formatPacific(e.scheduledRetryAt)}
                    </td>
                    <td className="py-3 px-4 font-medium text-amber-700">
                      {e.terminalDisposition}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
