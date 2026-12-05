'use client';

import React, { useState } from 'react';
import Markdown from 'react-markdown';
import { Brain, ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react';
import { useAuth } from './AuthProvider';

interface HighThinkingPanelProps {
  mode: 'job_fit' | 'portfolio_strategy' | 'custom_query';
  jobId?: number;
  jobTitle?: string;
  companyName?: string;
  defaultPrompt?: string;
}

export function HighThinkingPanel({
  mode,
  jobId,
  jobTitle,
  companyName,
  defaultPrompt,
}: HighThinkingPanelProps) {
  const { user, signInWithGoogle, authFetch } = useAuth();
  const [prompt, setPrompt] = useState(
    defaultPrompt ||
      (mode === 'job_fit' && jobTitle
        ? `Evaluate how well "${jobTitle}" at ${companyName || 'this company'} aligns with an early-career software engineer in Greater Seattle. Highlight commute/transit feasibility, missing salary/sponsorship disclosures, and key preparation focus areas.`
        : 'Analyze the current Greater Seattle early-career engineering openings and recommend a prioritized 7-day application strategy across Seattle, Bellevue, and Redmond corridors.'),
  );
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    model: string;
    thinkingLevel: string;
    answerMarkdown: string;
    thoughtsSummary: string | null;
  } | null>(null);
  const [showThoughts, setShowThoughts] = useState(false);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setRunning(true);
    setError(null);
    try {
      const resp = await authFetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          jobId,
          prompt,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Analysis failed.');
      } else {
        setResult(data);
      }
    } catch {
      setError('Unable to reach the analysis service.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#F0F7F8] text-[#0F4C5C] flex items-center justify-center shrink-0">
            <Brain className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              High-Thinking Deep Analysis
            </h3>
            <p className="text-xs text-slate-500">
              Grounded in verified job facts · Never infers absent pay, sponsorship, or dates
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono text-slate-500 shrink-0">
          Deep Reasoning
        </span>
      </div>

      {!user ? (
        <div className="p-4 rounded-md bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Sign in with Google to run deep multi-step job fit and Puget Sound strategy analysis.
          </p>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="px-3 py-1.5 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] transition-colors whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </div>
      ) : (
        <form onSubmit={handleAnalyze} className="space-y-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Ask a complex question about job fit, Seattle/Eastside commute corridors, or portfolio prioritization…"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F4C5C]"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              {jobId ? `Grounded on Job #${jobId}` : 'Grounded on top 20 indexed Puget Sound roles'}
            </span>
            <button
              type="submit"
              disabled={running || prompt.trim().length < 4}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3A47] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {running ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Thinking deeply…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Run Deep Analysis</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="pt-4 border-t border-slate-200 space-y-3">
          {result.thoughtsSummary && (
            <div className="rounded-md bg-slate-50 border border-slate-200">
              <button
                type="button"
                onClick={() => setShowThoughts((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-slate-700 hover:text-slate-900"
              >
                <span>Reasoning Summary</span>
                {showThoughts ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
              {showThoughts && (
                <div className="px-3 pb-3 text-xs text-slate-600 whitespace-pre-wrap border-t border-slate-200 pt-2">
                  {result.thoughtsSummary}
                </div>
              )}
            </div>
          )}

          <div className="prose prose-sm prose-slate max-w-none text-slate-800">
            <Markdown>{result.answerMarkdown}</Markdown>
          </div>
        </div>
      )}
    </section>
  );
}
