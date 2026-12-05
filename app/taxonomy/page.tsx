'use client';

import React, { useMemo, useState } from 'react';
import { Compass, MapPin, Search } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { parseOwnerTitleCorpus } from '@/lib/corpus';
import { V2_TITLE_CANDIDATES } from '@/lib/owner-corpus-raw';
import { evaluateTitle } from '@/lib/qualification';
import {
  classifyJobLocations,
  CORE_CITIES,
  getGeographyCorpusSummary,
  LINK_1_STATIONS,
  LINK_2_STATIONS,
  SOUNDER_STATIONS,
} from '@/lib/geography';
import { eligibilityTextClass } from '@/components/ClientFormatters';

export default function TaxonomyPage() {
  const [activeTab, setActiveTab] = useState<'titles' | 'geography'>('titles');

  // Interactive Title Classifier Tester
  const [testTitle, setTestTitle] = useState('Software Engineer II, Early Career');
  const [enableAdjacent, setEnableAdjacent] = useState(false);
  const [titleQuery, setTitleQuery] = useState('');

  // Interactive Puget Sound Location Classifier Tester
  const [testLocation, setTestLocation] = useState('Judkins Park, Seattle, WA');
  const [includeRemote, setIncludeRemote] = useState(true);
  const [includeExtendedRing, setIncludeExtendedRing] = useState(false);

  const ownerTitles = useMemo(() => parseOwnerTitleCorpus(), []);
  const geoSummary = useMemo(() => getGeographyCorpusSummary(), []);

  const titleTestResult = useMemo(
    () => evaluateTitle(testTitle, { enableAdjacent }),
    [testTitle, enableAdjacent],
  );

  const geoTestResult = useMemo(
    () =>
      classifyJobLocations(
        testLocation
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean),
        {
          includeRemote,
          includeHybrid: true,
          includeExtendedRing,
        },
      ),
    [testLocation, includeRemote, includeExtendedRing],
  );

  const filteredVariants = useMemo(() => {
    const q = titleQuery.trim().toLowerCase();
    const all = [
      ...ownerTitles.variants.map((v) => ({
        id: v.id,
        origin: 'owner',
        textRaw: v.textRaw,
        family: v.family,
        decision: v.expectedDecision,
        notes: v.annotation ?? null,
      })),
      ...V2_TITLE_CANDIDATES.map((v) => ({
        id: v.id,
        origin: 'v2',
        textRaw: v.text,
        family: 'V2 Candidate',
        decision: v.decision,
        notes: null as string | null,
      })),
    ];
    if (!q) return all;
    return all.filter(
      (v) =>
        v.textRaw.toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q) ||
        v.family.toLowerCase().includes(q),
    );
  }, [ownerTitles, titleQuery]);

  return (
    <WorkspaceShell
      title="Titles & Puget Sound Geography"
      subtitle="Live deterministic testers for the 148-variant title engine and 2026 Greater Seattle transit corpus"
    >
      <div className="space-y-6">
        {/* Mode switcher */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('titles')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors ${
              activeTab === 'titles'
                ? 'bg-[#0F4C5C] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Title Taxonomy ({ownerTitles.variants.length} Owner + {V2_TITLE_CANDIDATES.length} V2)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('geography')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors ${
              activeTab === 'geography'
                ? 'bg-[#0F4C5C] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Puget Sound Geography ({geoSummary.link1StationsCount + geoSummary.link2StationsCount} Link Stations)</span>
          </button>
        </div>

        {activeTab === 'titles' ? (
          <div className="space-y-6">
            {/* Live Title Tester */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Interactive Title Classifier Tester
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tests exact owner catalogue, DEC-CONFLICT-TITLE-01 (II + Early Career), hard/soft
                    negatives, and intern separation
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableAdjacent}
                    onChange={(e) => setEnableAdjacent(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F4C5C]"
                  />
                  <span>Enable Adjacent Roles (Data Scientist / Sales Eng)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-6 space-y-2">
                  <input
                    type="text"
                    aria-label="Test Job Title"
                    value={testTitle}
                    onChange={(e) => setTestTitle(e.target.value)}
                    placeholder="Type any job title to evaluate…"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
                  />
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {[
                      'Software Engineer II, Early Career',
                      'Senior Software Engineer, New Grad Programs',
                      'Associate Software Engineer',
                      'Software Engineer Intern - Summer 2026',
                      'Data Scientist - New Grad',
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => setTestTitle(sample)}
                        className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-md p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Decision</span>
                    <span className={`font-mono text-sm ${eligibilityTextClass(titleTestResult.decision)}`}>
                      {titleTestResult.decision}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Matched Variant ID</span>
                    <span className="font-mono text-slate-900">
                      {titleTestResult.variantId || 'Grammar Engine'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Family</span>
                    <span className="text-slate-900">{titleTestResult.family}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-500 shrink-0">Reason Codes</span>
                    <span className="font-mono text-[11px] text-slate-700 text-right">
                      {titleTestResult.reasonCodes.join(' · ')}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Owner Corpus Accounting */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">Raw Lines (jobs name.txt)</div>
                <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900">
                  {ownerTitles.totalLines}
                </div>
                <div className="text-[11px] text-slate-500">100% accounted</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">Owner Variants</div>
                <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900">
                  {ownerTitles.variants.length}
                </div>
                <div className="text-[11px] text-slate-500">
                  {ownerTitles.titleLines} titles + {ownerTitles.labels} labels
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">V2 Candidates</div>
                <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900">
                  {V2_TITLE_CANDIDATES.length}
                </div>
                <div className="text-[11px] text-slate-500">Early-career + grad roles</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">Search Queries &amp; Headings</div>
                <div className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900">
                  {ownerTitles.searchExpressions} / {ownerTitles.headings}
                </div>
                <div className="text-[11px] text-slate-500">
                  {ownerTitles.blanks} blanks · {ownerTitles.annotationsCount} notes
                </div>
              </div>
            </div>

            {/* Searchable Variant Table */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={titleQuery}
                    onChange={(e) => setTitleQuery(e.target.value)}
                    placeholder="Filter 148 indexed title variants…"
                    className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
                  />
                </div>
                <span className="text-xs font-mono text-slate-500">
                  {filteredVariants.length} variants
                </span>
              </div>
              <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 sticky top-0">
                      <th className="py-2.5 px-4">ID</th>
                      <th className="py-2.5 px-4">Raw Variant</th>
                      <th className="py-2.5 px-4">Family</th>
                      <th className="py-2.5 px-4">Decision</th>
                      <th className="py-2.5 px-4">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredVariants.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {v.id}
                        </td>
                        <td className="py-2 px-4 font-medium text-slate-900">{v.textRaw}</td>
                        <td className="py-2 px-4 text-slate-600">{v.family}</td>
                        <td className={`py-2 px-4 font-mono ${eligibilityTextClass(v.decision)}`}>
                          {v.decision}
                        </td>
                        <td className="py-2 px-4 text-slate-500">{v.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Live Geography Tester */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Interactive Puget Sound Location Classifier Tester
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tests 2026 Link 1 &amp; 2 Line Crosslake stations, Sounder, King/Snohomish/Pierce/Kitsap
                    cities, and Washington D.C. / same-name city rejection
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeRemote}
                      onChange={(e) => setIncludeRemote(e.target.checked)}
                    />
                    <span>Include Remote</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeExtendedRing}
                      onChange={(e) => setIncludeExtendedRing(e.target.checked)}
                    />
                    <span>Extended Ring (Olympia/Bellingham)</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-6 space-y-2">
                  <input
                    type="text"
                    aria-label="Test Location String"
                    value={testLocation}
                    onChange={(e) => setTestLocation(e.target.value)}
                    placeholder="Enter location string(s), semicolon-separated…"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#0F4C5C]"
                  />
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {[
                      'Judkins Park, Seattle, WA',
                      'Pinehurst, Seattle, WA',
                      'Washington, DC',
                      'Bellevue, NE',
                      'Redmond, OR',
                      'Federal Way, WA',
                      'Bremerton, WA',
                      'Remote - United States',
                      'Olympia, WA',
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => setTestLocation(sample)}
                        className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-md p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Geography Class</span>
                    <span
                      className={`font-mono text-sm font-semibold ${
                        geoTestResult.geoClass === 'OUTSIDE_REGION'
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {geoTestResult.geoClass}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Resolved Place</span>
                    <span className="text-slate-900 font-medium">
                      {geoTestResult.place || 'None / Rejected'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Workplace Type</span>
                    <span className="capitalize text-slate-900">{geoTestResult.workplaceType}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-500 shrink-0">Corridor Tags</span>
                    <span className="text-[#0F4C5C] text-right">
                      {geoTestResult.corridorTags.join(' · ') || 'None'}
                    </span>
                  </div>
                  <div className="pt-1 border-t border-slate-200 text-slate-600">
                    {geoTestResult.reason}
                  </div>
                </div>
              </div>
            </section>

            {/* Transit Corridors Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Link 1 Line ({LINK_1_STATIONS.length} Stations)
                </h3>
                <p className="text-xs text-slate-500">
                  Lynnwood City Center → Federal Way Downtown (incl. Pinehurst Sep 2026)
                </p>
                <div className="text-xs text-slate-700 leading-relaxed">
                  {LINK_1_STATIONS.join(' · ')}
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Link 2 Line Crosslake ({LINK_2_STATIONS.length} Stations)
                </h3>
                <p className="text-xs text-slate-500">
                  Full Crosslake connection (Mar 28, 2026) via Judkins Park &amp; Mercer Island
                </p>
                <div className="text-xs text-slate-700 leading-relaxed">
                  {LINK_2_STATIONS.join(' · ')}
                </div>
                <div className="pt-3 border-t border-slate-200">
                  <h4 className="text-xs font-semibold text-slate-900 mb-1">
                    Sounder N &amp; S Line ({SOUNDER_STATIONS.length} Stations)
                  </h4>
                  <div className="text-xs text-slate-600 leading-relaxed">
                    {SOUNDER_STATIONS.join(' · ')}
                  </div>
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Core 4-County Incorporated Cities ({CORE_CITIES.length})
                </h3>
                <p className="text-xs text-slate-500">
                  King, Snohomish, Pierce &amp; Kitsap counties (Ferry-dependent Kitsap flagged for
                  commute review)
                </p>
                <div className="text-xs text-slate-700 leading-relaxed max-h-56 overflow-y-auto">
                  {CORE_CITIES.map((c) => `${c.name} (${c.county})`).join(' · ')}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
