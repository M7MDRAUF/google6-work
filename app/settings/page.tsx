'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, LogIn, Plus, Trash2 } from 'lucide-react';
import { WorkspaceShell } from '@/components/WorkspaceShell';
import { useAuth } from '@/components/AuthProvider';
import { formatPacific } from '@/components/ClientFormatters';

interface SettingsResponse {
  settings: Record<string, unknown>;
  companyRules: Array<{
    id: number;
    companyName: string;
    rule: string;
    reason: string | null;
    createdAt: string;
  }>;
  savedViews: Array<{
    id: number;
    name: string;
    filterState: Record<string, string>;
    sort: string;
    createdAt: string;
  }>;
  notifications: Array<{
    id: number;
    title: string;
    body: string;
    isDigest: boolean;
    createdAt: string;
  }>;
  audit: Array<{
    id: number;
    actor: string;
    settingKey: string;
    newValue: unknown;
    reason: string | null;
    createdAt: string;
  }>;
}

export default function SettingsPage() {
  const { user, loading: authLoading, signInWithGoogle, authFetch } = useAuth();
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [companyRule, setCompanyRule] = useState<'watch' | 'block' | 'allow'>('watch');
  const [companyReason, setCompanyReason] = useState('');

  const loadSettings = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const resp = await authFetch('/api/settings');
      if (resp.ok) setData(await resp.json());
    } finally {
      setLoading(false);
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadSettings();
    });
    return () => {
      active = false;
    };
  }, [user, loadSettings]);

  const toggleSetting = async (key: string, nextVal: boolean) => {
    const resp = await authFetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_setting',
        key,
        value: nextVal,
        reason: `Policy toggled in Settings`,
      }),
    });
    if (resp.ok) await loadSettings();
  };

  const addCompanyRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    const resp = await authFetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upsert_company_rule',
        companyName: companyName.trim(),
        rule: companyRule,
        reason: companyReason.trim() || undefined,
      }),
    });
    if (resp.ok) {
      setCompanyName('');
      setCompanyReason('');
      await loadSettings();
    }
  };

  const deleteCompanyRule = async (id: number) => {
    await authFetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_company_rule', id }),
    });
    await loadSettings();
  };

  const deleteSavedView = async (id: number) => {
    await authFetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_saved_view', id }),
    });
    await loadSettings();
  };

  const buildViewHref = (view: SettingsResponse['savedViews'][number]) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(view.filterState || {})) {
      if (v) sp.set(k, v);
    }
    if (view.sort) sp.set('sort', view.sort);
    return `/jobs?${sp.toString()}`;
  };

  return (
    <WorkspaceShell
      title="Settings & Audit"
      subtitle="Qualification policy toggles, company allow/block/watch rules, saved views, inbox, and audited changes"
    >
      {!authLoading && !user ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 max-w-xl mx-auto">
          <h2 className="text-base font-semibold text-slate-900">
            Sign in to configure workspace settings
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
      ) : loading && !data ? (
        <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading settings…</span>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Qualification Policy Toggles */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Geography &amp; Title Qualification Policy
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {[
                {
                  key: 'geo.includeRemote',
                  label: 'Include Remote (WA-eligible) roles',
                  desc: 'Include US/WA remote postings alongside Puget Sound on-site roles.',
                  defaultVal: true,
                },
                {
                  key: 'geo.includeHybrid',
                  label: 'Include Hybrid Puget Sound roles',
                  desc: 'Accept hybrid offices in King, Snohomish, Pierce, and Kitsap counties.',
                  defaultVal: true,
                },
                {
                  key: 'geo.includeExtendedRing',
                  label: 'Include Extended Ring (Olympia, Bellingham, Lacey)',
                  desc: 'Default OFF. Enable to include Thurston/Whatcom/Skagit cities.',
                  defaultVal: false,
                },
                {
                  key: 'titles.enableAdjacent',
                  label: 'Enable Adjacent Families (Data Scientist / Sales Eng)',
                  desc: 'Default OFF. When enabled, routes adjacent early-career roles to Review.',
                  defaultVal: false,
                },
              ].map((item) => {
                const checked =
                  data.settings[item.key] === undefined
                    ? item.defaultVal
                    : Boolean(data.settings[item.key]);
                return (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-3 p-3.5 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50/70"
                  >
                    <div>
                      <div className="font-medium text-slate-900">{item.label}</div>
                      <div className="text-slate-500 mt-0.5">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => toggleSetting(item.key, e.target.checked)}
                      className="mt-1 rounded border-slate-300 text-[#0F4C5C]"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Company Rules */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Company Watch / Block / Allow Rules
                </h2>
                <p className="text-xs text-slate-500">
                  Watched companies gain +10 relevance; blocked companies are hidden from Jobs
                  Explorer
                </p>
              </div>
              <form onSubmit={addCompanyRule} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Company name (e.g., Temporal)"
                  className="sm:col-span-5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <select
                  aria-label="Rule Type"
                  value={companyRule}
                  onChange={(e) => setCompanyRule(e.target.value as 'watch' | 'block' | 'allow')}
                  className="sm:col-span-3 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="watch">Watch (+10)</option>
                  <option value="block">Block</option>
                  <option value="allow">Allow (Staffing)</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-4 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Rule</span>
                </button>
              </form>

              <div className="divide-y divide-slate-200 text-xs">
                {data.companyRules.length === 0 ? (
                  <p className="text-slate-500 py-3">No company rules configured yet.</p>
                ) : (
                  data.companyRules.map((r) => (
                    <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900">{r.companyName}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span
                          className={
                            r.rule === 'block'
                              ? 'text-red-700 font-medium uppercase'
                              : r.rule === 'watch'
                                ? 'text-[#0F4C5C] font-medium uppercase'
                                : 'text-emerald-700 font-medium uppercase'
                          }
                        >
                          {r.rule}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteCompanyRule(r.id)}
                        aria-label={`Remove rule for ${r.companyName}`}
                        className="p-1 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Saved Views & Notification Inbox */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Saved Explorer Views</h2>
                <p className="text-xs text-slate-500">One-click filter &amp; sort presets</p>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {data.savedViews.length === 0 ? (
                  <p className="text-slate-500 py-2">
                    No saved views yet. Create one from the Jobs Explorer filter bar.
                  </p>
                ) : (
                  data.savedViews.map((v) => (
                    <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                      <Link
                        href={buildViewHref(v)}
                        className="font-medium text-[#0F4C5C] hover:underline"
                      >
                        {v.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => deleteSavedView(v.id)}
                        aria-label={`Delete view ${v.name}`}
                        className="p-1 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  In-App Notification Inbox ({data.notifications.length})
                </h3>
                {data.notifications.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No notifications delivered yet (baseline runs emit 0 notifications).
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 text-xs max-h-52 overflow-y-auto">
                    {data.notifications.map((n) => (
                      <div key={n.id} className="py-2.5">
                        <div className="font-medium text-slate-900">{n.title}</div>
                        <div className="text-slate-600 mt-0.5">{n.body}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                          {formatPacific(n.createdAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Settings Audit Log */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                Settings &amp; Configuration Audit Log
              </h2>
            </div>
            <div className="overflow-x-auto">
              {data.audit.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No setting changes audited yet.</div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">Actor</th>
                      <th className="py-2.5 px-4">Key</th>
                      <th className="py-2.5 px-4">New Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.audit.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatPacific(a.createdAt)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{a.actor}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-900">{a.settingKey}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-600">
                          {JSON.stringify(a.newValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </WorkspaceShell>
  );
}
