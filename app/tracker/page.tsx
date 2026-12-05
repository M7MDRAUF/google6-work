'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Loader2, LogIn } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { formatShortDate } from '@/components/ClientFormatters';

interface TrackedJob {
  id: number;
  company: string;
  titleRaw: string;
  geographyPlace: string | null;
  geographyClass: string;
  detailUrl: string;
  compensationRaw: string | null;
  userState: {
    applicationStatus: string | null;
    applicationStatusAt: string | null;
    savedAt: string | null;
    appliedAt: string | null;
    note: string | null;
  } | null;
}

const STAGES = ['saved', 'applied', 'interviewing', 'offer', 'rejected', 'withdrawn'] as const;

export default function TrackerPage() {
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [jobs, setJobs] = useState<TrackedJob[]>([]);
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);

  const loadTracked = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch('/api/jobs?sort=newest');
      if (resp.ok) {
        const data = await resp.json();
        const tracked = (data.jobs || []).filter(
          (j: TrackedJob) => j.userState?.applicationStatus || j.userState?.savedAt || j.userState?.appliedAt,
        );
        setJobs(tracked);
      }
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadTracked();
    });
    return () => {
      active = false;
    };
  }, [user, loadTracked]);

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = { all: jobs.length };
    for (const s of STAGES) counts[s] = 0;
    for (const j of jobs) {
      const st = j.userState?.applicationStatus || (j.userState?.appliedAt ? 'applied' : 'saved');
      counts[st] = (counts[st] || 0) + 1;
    }
    return counts;
  }, [jobs]);

  const visible = useMemo(() => {
    if (stageFilter === 'all') return jobs;
    return jobs.filter((j) => {
      const st = j.userState?.applicationStatus || (j.userState?.appliedAt ? 'applied' : 'saved');
      return st === stageFilter;
    });
  }, [jobs, stageFilter]);

  const updateStage = async (jobId: number, nextStatus: string) => {
    const resp = await authFetch(`/api/jobs/${jobId}/state`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationStatus: nextStatus,
        applied: nextStatus === 'applied' ? true : undefined,
      }),
    });
    if (resp.ok) {
      await loadTracked();
    }
  };

  return (
    <WorkspaceShell
      title="Application Tracker"
      subtitle="Track saved roles, submitted applications, interviews, offers, and notes"
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">Sign in to view your tracker</h2>
          <p className="text-sm text-slate-600">
            Track status transitions from Saved through Offer with a persisted audit trail.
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
        <div className="space-y-5">
          {/* Stage summary strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {(['all', ...STAGES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter(st)}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  stageFilter === st
                    ? 'bg-[#0F4C5C] text-white border-[#0F4C5C]'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div
                  className={`text-[11px] uppercase tracking-wider font-medium ${
                    stageFilter === st ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  {st}
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-semibold">
                  {stageCounts[st] ?? 0}
                </div>
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            {loading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading tracked applications…</span>
              </div>
            ) : visible.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No tracked applications in this stage yet. Save or mark roles as Applied from the
                Jobs Explorer.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Role &amp; Company</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">Stage</th>
                    <th className="py-3 px-4">Updated</th>
                    <th className="py-3 px-4">Notes</th>
                    <th className="py-3 px-4 text-right">Posting</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visible.map((job) => {
                    const currentStage =
                      job.userState?.applicationStatus ||
                      (job.userState?.appliedAt ? 'applied' : 'saved');
                    return (
                      <tr key={job.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{job.titleRaw}</div>
                          <div className="text-slate-600">{job.company}</div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">
                          {job.geographyPlace || job.geographyClass}
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            aria-label={`Stage for ${job.titleRaw}`}
                            value={currentStage}
                            onChange={(e) => updateStage(job.id, e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 capitalize"
                          >
                            {STAGES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500">
                          {formatShortDate(
                            job.userState?.applicationStatusAt ||
                              job.userState?.appliedAt ||
                              job.userState?.savedAt,
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">
                          {job.userState?.note || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <a
                            href={job.detailUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#0F4C5C] hover:underline font-medium"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
