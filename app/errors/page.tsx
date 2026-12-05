'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, LogIn } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { formatPacific } from '@/components/ClientFormatters';

interface ErrorRow {
  id: number;
  publicErrorId: string;
  code: string;
  classification: string;
  runId: number | null;
  sourceHost: string | null;
  stage: string;
  messageSafe: string;
  retryable: boolean;
  retryAt: string | null;
  remediation: string | null;
  createdAt: string;
}

export default function ErrorsPage() {
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [errors, setErrors] = useState<ErrorRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadErrors = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch('/api/errors');
      if (resp.ok) {
        const data = await resp.json();
        setErrors(data.errors || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadErrors();
    });
    return () => {
      active = false;
    };
  }, [user, loadErrors]);

  return (
    <WorkspaceShell
      title="Errors & Quarantine"
      subtitle="Sanitized source failures, offline checks, and remediation guidance"
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">
            Sign in to view sanitized error history
          </h2>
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
              <span>Loading error records…</span>
            </div>
          ) : errors.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-800">No errors recorded</p>
              <p className="text-xs text-slate-500">
                Source failures are isolated per board and logged here with safe, redacted messages.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Error ID &amp; Time</th>
                  <th className="py-3 px-4">Code &amp; Stage</th>
                  <th className="py-3 px-4">Host / Run</th>
                  <th className="py-3 px-4">Safe Message &amp; Remediation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {errors.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{e.publicErrorId}</div>
                      <div className="text-[11px] text-slate-500">
                        {formatPacific(e.createdAt)}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <div className="text-red-700 font-semibold">{e.code}</div>
                      <div className="text-slate-500">{e.stage}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      <div>{e.sourceHost || 'system'}</div>
                      {e.runId && (
                        <Link
                          href={`/runs/${e.runId}/live`}
                          className="text-[#0F4C5C] hover:underline text-[11px]"
                        >
                          Run #{e.runId}
                        </Link>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{e.messageSafe}</div>
                      {e.remediation && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{e.remediation}</div>
                      )}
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
