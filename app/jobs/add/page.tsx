'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ExternalLink, Loader2, LogIn, Plus, ShieldAlert } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { eligibilityTextClass } from '@/components/ClientFormatters';

export default function AddJobPage() {
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [url, setUrl] = useState('');
  const [titleOverride, setTitleOverride] = useState('');
  const [companyOverride, setCompanyOverride] = useState('');
  const [locationOverride, setLocationOverride] = useState('');
  const [compensationOverride, setCompensationOverride] = useState('');
  const [descriptionOverride, setDescriptionOverride] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualNotice, setManualNotice] = useState(false);
  const [created, setCreated] = useState<{
    id: number;
    titleRaw: string;
    company: string;
    eligibility: string;
    geographyClass: string;
    geographyPlace: string | null;
    relevanceScore: number;
    detailUrl: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setError(null);
    setManualNotice(false);
    setCreated(null);
    try {
      const resp = await authFetch('/api/jobs/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: url.trim(),
          titleOverride: titleOverride.trim() || undefined,
          companyOverride: companyOverride.trim() || undefined,
          locationOverride: locationOverride.trim() || undefined,
          compensationOverride: compensationOverride.trim() || undefined,
          descriptionOverride: descriptionOverride.trim() || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not add job.');
        if (data.manualRequired) setManualNotice(true);
      } else {
        setCreated(data.job);
      }
    } catch {
      setError('Failed to submit job URL.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceShell
      title="Add Job by URL"
      subtitle="SSRF-protected single-posting extraction or compliant manual entry for LinkedIn, Indeed, and Glassdoor"
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">Sign in to add jobs</h2>
          <p className="text-sm text-slate-600">
            Added roles are normalized, classified against the Greater Seattle geography and title
            engines, deduplicated, and stored in Cloud SQL.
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
        <div className="max-w-2xl space-y-6">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
          >
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-900">
                Official Job Posting URL (HTTPS only)
              </label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://boards.greenhouse.io/company/jobs/123456 or https://www.linkedin.com/jobs/view/..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F4C5C]"
              />
              <p className="text-[11px] text-slate-500">
                Private IP/localhost targets are blocked. Manual-only boards (LinkedIn, Indeed,
                Glassdoor, Handshake, Built In) are never scraped automatically — supply details
                below to store them cleanly.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Job Title (optional for public ATS; required for manual-only)
                </label>
                <input
                  type="text"
                  value={titleOverride}
                  onChange={(e) => setTitleOverride(e.target.value)}
                  placeholder="Software Engineer - New Grad"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Company</label>
                <input
                  type="text"
                  value={companyOverride}
                  onChange={(e) => setCompanyOverride(e.target.value)}
                  placeholder="e.g., Smartsheet or Rover"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Location(s) (semicolon-separated)
                </label>
                <input
                  type="text"
                  value={locationOverride}
                  onChange={(e) => setLocationOverride(e.target.value)}
                  placeholder="Bellevue, WA; Hybrid"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Published Compensation (if stated)
                </label>
                <input
                  type="text"
                  value={compensationOverride}
                  onChange={(e) => setCompensationOverride(e.target.value)}
                  placeholder="$120,000 - $145,000"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Description Excerpt (optional — improves experience &amp; eligibility fact extraction)
              </label>
              <textarea
                value={descriptionOverride}
                onChange={(e) => setDescriptionOverride(e.target.value)}
                rows={4}
                placeholder="Paste key qualifications, years of experience, or sponsorship statements…"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
              />
            </div>

            {error && (
              <div
                className={`p-3.5 rounded-md border text-xs flex items-start gap-2 ${
                  manualNotice
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href="/jobs"
                className="px-3.5 py-2 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting || !url.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{submitting ? 'Qualifying & Saving…' : 'Qualify & Save Job'}</span>
              </button>
            </div>
          </form>

          {created && (
            <div className="bg-white border border-emerald-200 rounded-lg p-5 space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Job Saved &amp; Qualified</span>
              </div>
              <div className="text-sm font-medium text-slate-900">
                {created.titleRaw} — {created.company}
              </div>
              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2">
                <span className={eligibilityTextClass(created.eligibility)}>
                  {created.eligibility}
                </span>
                <span>·</span>
                <span>{created.geographyPlace || created.geographyClass}</span>
                <span>·</span>
                <span className="font-mono">Score {created.relevanceScore}/100</span>
              </div>
              <div className="pt-2 flex items-center gap-4 text-xs">
                <Link href="/jobs" className="font-medium text-[#0F4C5C] hover:underline">
                  View in Jobs Explorer
                </Link>
                <a
                  href={created.detailUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                >
                  <span>Official Link</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
