'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Bookmark,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  LogIn,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { HighThinkingPanel } from '@/components/HighThinkingPanel';
import {
  downloadAuthenticatedFile,
  eligibilityTextClass,
  formatPacific,
  formatShortDate,
} from '@/components/ClientFormatters';

interface JobRecord {
  id: number;
  company: string;
  titleRaw: string;
  atsFamily: string;
  sourceHost: string;
  detailUrl: string;
  applyUrl: string | null;
  locationsRaw: string[];
  workplaceType: string;
  employmentType: string;
  descriptionText: string;
  compensationRaw: string | null;
  payRangeMissing: boolean;
  postedAt: string | null;
  postedAtConfidence: string;
  firstSeenAt: string;
  closingAt: string | null;
  staffingFlag: boolean;
  staffingEvidence: string | null;
  titleDecision: string;
  titleVariantId: string | null;
  titleFamily: string | null;
  experienceDecision: string;
  experienceEvidence: string | null;
  geographyClass: string;
  geographyPlace: string | null;
  corridorTags: string[];
  eligibility: string;
  reasonCodes: string[];
  eligibilityFacts: {
    citizenship: string;
    clearance: string;
    sponsorship: string;
    workAuthorization: string;
  };
  relevanceScore: number;
  relevanceComponents: {
    title: number;
    geography: number;
    dateConfidence: number;
    experience: number;
    watch: number;
  };
  isNew: boolean;
  newEventKind: string | null;
  companyRule: string | null;
  userState: {
    viewedAt: string | null;
    dismissedAt: string | null;
    savedAt: string | null;
    appliedAt: string | null;
    applicationStatus: string | null;
    note: string | null;
  } | null;
}

const TABS = [
  { id: 'all', label: 'All Eligible' },
  { id: 'new', label: 'New Jobs' },
  { id: 'review', label: 'Review Queue' },
  { id: 'intern', label: 'Internships' },
  { id: 'closing', label: 'Closing Soon' },
  { id: 'saved', label: 'Saved' },
];

function JobsExplorerInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();

  const [tab, setTab] = useState(searchParams.get('tab') || 'all');
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [geo, setGeo] = useState(searchParams.get('geo') || '');
  const [workplace, setWorkplace] = useState(searchParams.get('workplace') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'relevance_desc');

  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobRecord | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingState, setSavingState] = useState(false);
  const [savedViewName, setSavedViewName] = useState('');
  const [saveViewNotice, setSaveViewNotice] = useState<string | null>(null);

  const buildQueryString = useCallback(
    (extra?: Record<string, string>) => {
      const sp = new URLSearchParams();
      if (tab && tab !== 'all') sp.set('tab', tab);
      if (q.trim()) sp.set('q', q.trim());
      if (geo) sp.set('geo', geo);
      if (workplace) sp.set('workplace', workplace);
      if (sort && sort !== 'relevance_desc') sp.set('sort', sort);
      if (extra) {
        for (const [k, v] of Object.entries(extra)) sp.set(k, v);
      }
      return sp.toString();
    },
    [tab, q, geo, workplace, sort],
  );

  const loadJobs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString();
      const resp = await authFetch(`/api/jobs${qs ? `?${qs}` : ''}`);
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        setError(body.error || 'Failed to fetch jobs.');
      } else {
        const data = await resp.json();
        setJobs(data.jobs || []);
      }
    } catch {
      setError('Unable to reach jobs API.');
    } finally {
      setLoading(false);
    }
  }, [user, authFetch, buildQueryString]);

  useEffect(() => {
    const qs = buildQueryString();
    router.replace(`/jobs${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [buildQueryString, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadJobs();
    });
    return () => {
      active = false;
    };
  }, [user, loadJobs]);

  const updateJobState = async (
    jobId: number,
    patch: {
      saved?: boolean;
      applied?: boolean;
      dismissed?: boolean;
      viewed?: boolean;
      applicationStatus?: string | null;
      note?: string | null;
    },
  ) => {
    setSavingState(true);
    try {
      const resp = await authFetch(`/api/jobs/${jobId}/state`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (resp.ok) {
        const { state } = await resp.json();
        setJobs((prev) =>
          prev
            .map((j) => (j.id === jobId ? { ...j, userState: state } : j))
            .filter((j) => !(patch.dismissed && j.id === jobId)),
        );
        setSelectedJob((prev) => (prev && prev.id === jobId ? { ...prev, userState: state } : prev));
      }
    } finally {
      setSavingState(false);
    }
  };

  const handleSaveView = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!savedViewName.trim() || !user) return;
    const resp = await authFetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_saved_view',
        name: savedViewName.trim(),
        filterState: { tab, q, geo, workplace },
        sort,
      }),
    });
    if (resp.ok) {
      setSaveViewNotice(`Saved view "${savedViewName.trim()}"`);
      setSavedViewName('');
      setTimeout(() => setSaveViewNotice(null), 3000);
    }
  };

  const openDetail = (job: JobRecord) => {
    setSelectedJob(job);
    setNoteDraft(job.userState?.note || '');
    if (user && !job.userState?.viewedAt) {
      void updateJobState(job.id, { viewed: true });
    }
  };

  return (
    <WorkspaceShell
      title="Jobs Explorer"
      subtitle="Search, filter, sort, verify official links, and inspect qualification facts"
      primaryAction={
        user ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                downloadAuthenticatedFile(
                  authFetch,
                  `/api/jobs?${buildQueryString({ format: 'csv' })}`,
                  'puget-sound-jobs.csv',
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <Link
              href="/jobs/add"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] whitespace-nowrap"
            >
              <span>Add by URL</span>
            </Link>
          </div>
        ) : undefined
      }
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">
            Sign in to explore live Puget Sound jobs
          </h2>
          <p className="text-sm text-slate-600">
            Your discovered ATS postings, saved views, dismissals, and application tracker states
            are persisted securely per account in Cloud SQL.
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
          {/* Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
            <div className="flex flex-wrap items-center gap-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-[#0F4C5C] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {loading ? 'Loading…' : `${jobs.length} roles`}
            </span>
          </div>

          {/* Search & Composable Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search title, company, station, or keyword…"
                  className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F4C5C]"
                />
              </div>

              <select
                aria-label="Filter by Geography Class"
                value={geo}
                onChange={(e) => setGeo(e.target.value)}
                className="md:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#0F4C5C]"
              >
                <option value="">All Puget Sound Geographies</option>
                <option value="EXACT_CITY">Exact Core City</option>
                <option value="TRANSIT_CORRIDOR">Link / Sounder Corridor</option>
                <option value="NEAR_CITY">Near Puget Sound City</option>
                <option value="HYBRID_REGION">Hybrid Region</option>
                <option value="REMOTE_ELIGIBLE">Remote (WA Eligible)</option>
                <option value="UNKNOWN">Location Unknown</option>
              </select>

              <select
                aria-label="Filter by Workplace Type"
                value={workplace}
                onChange={(e) => setWorkplace(e.target.value)}
                className="md:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#0F4C5C]"
              >
                <option value="">Any Workplace</option>
                <option value="onsite">On-site</option>
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
                <option value="unknown">Not stated</option>
              </select>

              <select
                aria-label="Sort Jobs"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="md:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#0F4C5C]"
              >
                <option value="relevance_desc">Sort: Relevance (Highest)</option>
                <option value="newest">Sort: First Seen (Newest)</option>
                <option value="posted_desc">Sort: Posted Date (Newest)</option>
                <option value="title_asc">Sort: Title (A–Z)</option>
                <option value="title_desc">Sort: Title (Z–A)</option>
                <option value="company_asc">Sort: Company (A–Z)</option>
                <option value="company_desc">Sort: Company (Z–A)</option>
                <option value="closing_asc">Sort: Closing Soonest</option>
              </select>
            </div>

            <form onSubmit={handleSaveView} className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={savedViewName}
                onChange={(e) => setSavedViewName(e.target.value)}
                placeholder="Save current filter & sort as view…"
                className="px-2.5 py-1 rounded-md border border-slate-200 text-xs text-slate-800 w-56 focus:outline-none focus:border-[#0F4C5C]"
              />
              <button
                type="submit"
                disabled={!savedViewName.trim()}
                className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Save View
              </button>
              {saveViewNotice && (
                <span className="text-xs text-emerald-700">{saveViewNotice}</span>
              )}
            </form>
          </div>

          {error && (
            <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Jobs Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            {loading ? (
              <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Querying indexed jobs…</span>
              </div>
            ) : jobs.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800">
                  No jobs match the current filter criteria
                </p>
                <p className="text-xs text-slate-500">
                  Run a discovery scan from Overview or add a job directly by URL.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Role &amp; Company</th>
                    <th className="py-3 px-4">Geography &amp; Workplace</th>
                    <th className="py-3 px-4">Eligibility &amp; Score</th>
                    <th className="py-3 px-4">Published Pay</th>
                    <th className="py-3 px-4">Posted / First Seen</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {jobs.map((job) => (
                    <tr
                      key={job.id}
                      onClick={() => openDetail(job)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-semibold text-slate-900 flex items-center gap-2">
                          <span className="truncate">{job.titleRaw}</span>
                          {job.isNew && (
                            <span className="text-[10px] font-semibold uppercase text-[#0F4C5C] shrink-0">
                              NEW
                            </span>
                          )}
                        </div>
                        <div className="text-slate-600 mt-0.5 truncate">
                          {job.company} · <span className="text-slate-400">{job.atsFamily}</span>
                          {job.staffingFlag && (
                            <span className="text-amber-700 font-medium"> · Staffing Flag</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        <div>{job.geographyPlace || job.geographyClass}</div>
                        <div className="text-slate-500 capitalize">
                          {job.workplaceType} · {job.employmentType.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className={eligibilityTextClass(job.eligibility)}>
                          {job.eligibility}
                        </div>
                        <div className="text-slate-500 font-mono tabular-nums">
                          Score {job.relevanceScore}/100
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {job.compensationRaw ? (
                          <span className="font-mono tabular-nums">{job.compensationRaw}</span>
                        ) : (
                          <span className="text-slate-500">
                            Not stated{job.payRangeMissing ? ' (WA missing)' : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-mono tabular-nums">
                        <div>
                          {job.postedAt ? formatShortDate(job.postedAt) : 'Date not stated'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Seen {formatShortDate(job.firstSeenAt)}
                        </div>
                      </td>
                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateJobState(job.id, {
                                saved: !job.userState?.savedAt,
                                applicationStatus: !job.userState?.savedAt ? 'saved' : null,
                              })
                            }
                            title="Save job"
                            className={`p-1.5 rounded-md border ${
                              job.userState?.savedAt
                                ? 'border-[#0F4C5C] text-[#0F4C5C] bg-[#F0F7F8]'
                                : 'border-slate-200 text-slate-500 hover:text-slate-900'
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </button>
                          <a
                            href={job.detailUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium"
                          >
                            <span>Apply</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Job Detail Slide-over Drawer */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setSelectedJob(null)}
          />
          <div className="relative w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 z-10 p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="min-w-0">
                <div className="text-xs text-slate-500">
                  {selectedJob.company} · {selectedJob.atsFamily} ·{' '}
                  <span className={eligibilityTextClass(selectedJob.eligibility)}>
                    {selectedJob.eligibility}
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900 mt-1">
                  {selectedJob.titleRaw}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {selectedJob.locationsRaw.join(' · ') || 'Location not stated'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                aria-label="Close job detail"
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Official Verified Link + Tracker Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={selectedJob.detailUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47]"
              >
                <span>Open Official Posting</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <select
                aria-label="Application Tracker Status"
                value={selectedJob.userState?.applicationStatus || ''}
                disabled={savingState}
                onChange={(e) => {
                  const val = e.target.value || null;
                  void updateJobState(selectedJob.id, {
                    applicationStatus: val,
                    saved: val === 'saved' ? true : undefined,
                    applied: val === 'applied' ? true : undefined,
                  });
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800"
              >
                <option value="">Tracker: Not Tracked</option>
                <option value="saved">Saved</option>
                <option value="applied">Applied</option>
                <option value="interviewing">Interviewing</option>
                <option value="offer">Offer</option>
                <option value="rejected">Rejected</option>
                <option value="withdrawn">Withdrawn</option>
              </select>

              <button
                type="button"
                disabled={savingState}
                onClick={() =>
                  updateJobState(selectedJob.id, { dismissed: true }).then(() =>
                    setSelectedJob(null),
                  )
                }
                className="px-3 py-2 rounded-md border border-slate-300 text-xs text-slate-600 hover:bg-slate-50"
              >
                Dismiss
              </button>
            </div>

            {/* Deterministic Facts Grid (Never Inferred) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-md p-4">
              <div>
                <div className="text-slate-500">Published Compensation</div>
                <div className="font-medium text-slate-900 mt-0.5 font-mono">
                  {selectedJob.compensationRaw || 'Not stated'}
                </div>
                {selectedJob.payRangeMissing && (
                  <div className="text-[11px] text-amber-700 mt-0.5">
                    WA pay range not published (informational per RCW 49.58.110)
                  </div>
                )}
              </div>
              <div>
                <div className="text-slate-500">Posted vs. First Seen</div>
                <div className="font-medium text-slate-900 mt-0.5 font-mono">
                  Posted: {selectedJob.postedAt ? formatPacific(selectedJob.postedAt) : 'Not stated'}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  First Seen: {formatPacific(selectedJob.firstSeenAt)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Why This Rank (rel_v1: {selectedJob.relevanceScore}/100)</div>
                <div className="font-mono text-slate-800 mt-0.5">
                  Title {selectedJob.relevanceComponents.title} + Geo{' '}
                  {selectedJob.relevanceComponents.geography} + Date{' '}
                  {selectedJob.relevanceComponents.dateConfidence} + Exp{' '}
                  {selectedJob.relevanceComponents.experience} + Watch{' '}
                  {selectedJob.relevanceComponents.watch}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Transit &amp; Corridor Match</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {selectedJob.geographyPlace || selectedJob.geographyClass}
                </div>
                {selectedJob.corridorTags.length > 0 && (
                  <div className="text-[11px] text-[#0F4C5C] mt-0.5">
                    {selectedJob.corridorTags.join(' · ')}
                  </div>
                )}
              </div>
            </div>

            {/* Verbatim Eligibility Facts */}
            <div className="space-y-2 text-xs">
              <h3 className="font-semibold text-slate-900">
                Verbatim Eligibility &amp; Qualification Facts
              </h3>
              <dl className="grid grid-cols-1 gap-2 border border-slate-200 rounded-md p-3.5 bg-white">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Experience</dt>
                  <dd className="text-slate-900 text-right">
                    {selectedJob.experienceDecision}
                    {selectedJob.experienceEvidence ? ` — "${selectedJob.experienceEvidence}"` : ''}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Sponsorship</dt>
                  <dd className="text-slate-900 text-right">
                    {selectedJob.eligibilityFacts.sponsorship}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Citizenship</dt>
                  <dd className="text-slate-900 text-right">
                    {selectedJob.eligibilityFacts.citizenship}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Security Clearance</dt>
                  <dd className="text-slate-900 text-right">
                    {selectedJob.eligibilityFacts.clearance}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Work Authorization</dt>
                  <dd className="text-slate-900 text-right">
                    {selectedJob.eligibilityFacts.workAuthorization}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Reason Codes</dt>
                  <dd className="text-slate-700 font-mono text-[11px] text-right">
                    {selectedJob.reasonCodes.join(' · ')}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-900">
                Application Notes
              </label>
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                rows={3}
                placeholder="Referral contact, interview dates, resume version…"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
              />
              <button
                type="button"
                disabled={savingState}
                onClick={() => updateJobState(selectedJob.id, { note: noteDraft })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>Save Note</span>
              </button>
            </div>

            {/* High-Thinking Deep Analysis for this specific job */}
            <HighThinkingPanel
              key={selectedJob.id}
              mode="job_fit"
              jobId={selectedJob.id}
              jobTitle={selectedJob.titleRaw}
              companyName={selectedJob.company}
            />

            {/* Description excerpt */}
            {selectedJob.descriptionText && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Posting Excerpt (PII Redacted)
                </h3>
                <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-md p-4 max-h-64 overflow-y-auto">
                  {selectedJob.descriptionText}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}

export default function JobsPage() {
  return (
    <Suspense
      fallback={
        <WorkspaceShell title="Jobs Explorer" subtitle="Loading jobs…">
          <div className="p-8 text-sm text-slate-500">Loading explorer…</div>
        </WorkspaceShell>
      }
    >
      <JobsExplorerInner />
    </Suspense>
  );
}
