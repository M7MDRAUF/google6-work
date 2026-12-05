'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { parseOwnerSourceCorpus } from '@/lib/corpus';
import { VERIFIED_PUBLIC_ATS_BOARDS } from '@/lib/owner-corpus-raw';

interface SourceRow {
  id: number;
  sourceKey: string;
  origin: string;
  rawValue: string;
  lineNo: number | null;
  host: string;
  patternKind: string;
  atsFamily: string;
  site: string | null;
  disposition: string;
  dispositionReason: string | null;
  duplicateOf: string | null;
  health: string;
}

export default function SourcesPage() {
  const { user, authFetch } = useAuth();
  const [dbSources, setDbSources] = useState<SourceRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [dispositionFilter, setDispositionFilter] = useState('');
  const [originFilter, setOriginFilter] = useState('');

  // Local deterministic fallback so all 395 owner lines + 12 verified public boards are inspectable immediately
  const localSources = useMemo(() => {
    const parsed = parseOwnerSourceCorpus();
    const ownerRows: SourceRow[] = parsed.lines.map((l, idx) => ({
      id: idx + 1,
      sourceKey: `OWN-SRC-L${String(l.lineNo).padStart(3, '0')}`,
      origin: 'owner',
      rawValue: l.rawValue,
      lineNo: l.lineNo,
      host: l.host,
      patternKind: l.patternKind,
      atsFamily: l.atsFamily,
      site: null,
      disposition: l.disposition,
      dispositionReason: l.dispositionReason,
      duplicateOf: l.duplicateOf ?? null,
      health: 'unknown',
    }));
    const boardRows: SourceRow[] = VERIFIED_PUBLIC_ATS_BOARDS.map((b, idx) => ({
      id: 1000 + idx,
      sourceKey: b.sourceKey,
      origin: 'v3',
      rawValue: b.endpointTemplate,
      lineNo: null,
      host: b.host,
      patternKind: 'exact',
      atsFamily: b.atsFamily,
      site: b.company,
      disposition: 'enabled',
      dispositionReason: `${b.company} — ${b.notes}`,
      duplicateOf: null,
      health: 'healthy',
    }));
    return {
      summary: parsed,
      rows: [...boardRows, ...ownerRows],
    };
  }, []);

  const loadSources = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch('/api/sources');
      if (resp.ok) {
        const data = await resp.json();
        setDbSources(data.sources || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadSources();
    });
    return () => {
      active = false;
    };
  }, [user, loadSources]);

  const activeRows = dbSources ?? localSources.rows;

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return activeRows.filter((r) => {
      if (dispositionFilter && r.disposition !== dispositionFilter) return false;
      if (originFilter && r.origin !== originFilter) return false;
      if (query) {
        const hay = `${r.sourceKey} ${r.host} ${r.rawValue} ${r.site ?? ''} ${r.atsFamily}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [activeRows, q, dispositionFilter, originFilter]);

  const toggleSource = async (row: SourceRow) => {
    if (!user || !dbSources) return;
    const nextDisposition = row.disposition === 'enabled' ? 'disabled' : 'enabled';
    const resp = await authFetch('/api/sources', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: row.id,
        disposition: nextDisposition,
        reason: `Toggled to ${nextDisposition} in Source Registry`,
      }),
    });
    if (resp.ok) {
      setDbSources((prev) =>
        prev
          ? prev.map((s) => (s.id === row.id ? { ...s, disposition: nextDisposition } : s))
          : prev,
      );
    }
  };

  return (
    <WorkspaceShell
      title="Source Registry"
      subtitle="100% accounting of 395 owner source lines + 12 verified public ATS boards"
    >
      <div className="space-y-5">
        {/* Accounting strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Owner Source Lines</div>
            <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900">
              {localSources.summary.totalLines}
            </div>
            <div className="text-[11px] text-slate-500">
              {localSources.summary.uniqueHosts} unique hosts
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Verified Live ATS Boards</div>
            <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-emerald-700">
              {VERIFIED_PUBLIC_ATS_BOARDS.length}
            </div>
            <div className="text-[11px] text-slate-500">Greenhouse · Ashby · Lever</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Exact Duplicates</div>
            <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900">
              {localSources.summary.duplicateOccurrences}
            </div>
            <div className="text-[11px] text-slate-500">Linked to canonical line</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Wildcard / Family</div>
            <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900">
              {localSources.summary.wildcardsCount}
            </div>
            <div className="text-[11px] text-slate-500">
              {localSources.summary.wwwApexPairsCount} www/apex pairs
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Typo Pair Flagged</div>
            <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-amber-700">
              1
            </div>
            <div className="text-[11px] text-slate-500">L309 → L10 (myworkdayjobs)</div>
          </div>
        </div>

        {/* Filter bar */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search host, company, source key, or ATS family…"
              className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
            />
          </div>
          <select
            aria-label="Filter by Disposition"
            value={dispositionFilter}
            onChange={(e) => setDispositionFilter(e.target.value)}
            className="md:col-span-4 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800"
          >
            <option value="">All Dispositions ({activeRows.length})</option>
            <option value="enabled">Enabled (Live API)</option>
            <option value="pending_probe">Pending Probe</option>
            <option value="manual">Manual Only (ToS/Auth)</option>
            <option value="family">ATS Family / Wildcard</option>
            <option value="duplicate">Duplicate Pointer</option>
            <option value="typo">Typo Flagged</option>
            <option value="generic">Generic / Non-Job Host</option>
            <option value="disabled">Disabled</option>
          </select>
          <select
            aria-label="Filter by Origin"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            className="md:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800"
          >
            <option value="">All Origins</option>
            <option value="v3">V3 Verified Public ATS Boards</option>
            <option value="owner">Owner Corpus (395 lines)</option>
          </select>
        </div>

        {/* Table */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          {loading ? (
            <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading Cloud SQL sources…</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Key / Line</th>
                  <th className="py-3 px-4">Host / Board</th>
                  <th className="py-3 px-4">ATS Family</th>
                  <th className="py-3 px-4">Disposition &amp; Reason</th>
                  <th className="py-3 px-4 text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.slice(0, 150).map((row) => (
                  <tr key={row.sourceKey} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {row.sourceKey}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-mono text-slate-900 font-medium">
                        {row.site ? `${row.site} (${row.host})` : row.rawValue}
                      </div>
                      {row.duplicateOf && (
                        <div className="text-[11px] text-slate-400">
                          Canonical: {row.duplicateOf}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 capitalize">{row.atsFamily}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={
                          row.disposition === 'enabled'
                            ? 'text-emerald-700 font-semibold'
                            : row.disposition === 'typo' || row.disposition === 'manual'
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-600 font-medium'
                        }
                      >
                        {row.disposition}
                      </span>
                      {row.dispositionReason && (
                        <div className="text-[11px] text-slate-500 mt-0.5 max-w-md">
                          {row.dispositionReason}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {user && dbSources && (row.disposition === 'enabled' || row.disposition === 'disabled') ? (
                        <button
                          type="button"
                          onClick={() => toggleSource(row)}
                          className="px-2.5 py-1 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {row.disposition === 'enabled' ? 'Disable' : 'Enable'}
                        </button>
                      ) : (
                        <span className="text-slate-400 text-[11px]">{row.origin}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {filtered.length > 150 && (
            <div className="px-4 py-3 border-t border-slate-200 text-xs text-slate-500">
              Showing first 150 of {filtered.length} matching sources. Narrow your search or filter to
              inspect specific lines.
            </div>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
