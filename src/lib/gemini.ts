import { GoogleGenAI, ThinkingLevel } from '@google/genai';

let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

export interface HighThinkingAnalysisInput {
  mode: 'job_fit' | 'portfolio_strategy' | 'custom_query';
  prompt: string;
  contextSummary: string;
}

export interface HighThinkingAnalysisOutput {
  model: string;
  thinkingLevel: string;
  answerMarkdown: string;
  thoughtsSummary: string | null;
}

/**
 * Runs deep reasoning analysis via gemini-4-carbon with ThinkingLevel.HIGH.
 * Intentionally omits maxOutputTokens and deprecated sampling parameters so
 * deep reasoning is never truncated.
 */
export async function runHighThinkingAnalysis(
  input: HighThinkingAnalysisInput,
): Promise<HighThinkingAnalysisOutput> {
  const ai = getGeminiClient();

  const systemInstruction = [
    'You are an early-career software engineering career strategist specializing in the Greater Seattle / Puget Sound technology job market (King, Snohomish, Pierce, and Kitsap counties, Sound Transit Link 1 Line and Link 2 Line Crosslake corridors).',
    'STRICT FACTUALITY RULES:',
    '1. Never invent or infer salary ranges, visa sponsorship, citizenship requirements, security clearances, work authorization, or posting dates that are not explicitly present in the provided job context. If absent, explicitly say "Not stated".',
    '2. Cite exact company names, job titles, corridor locations, and deterministic qualification facts from the provided context.',
    '3. Keep recommendations actionable, structured with clear Markdown headings and concise bullet points tailored to an early-career / new-grad software engineer.',
  ].join('\n');

  const combinedContents = [
    `Analysis Mode: ${input.mode}`,
    '',
    '### Grounded Platform Context',
    input.contextSummary,
    '',
    '### Request',
    input.prompt,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-carbon',
    contents: combinedContents,
    config: {
      systemInstruction,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
      },
    },
  });

  // Extract optional thought summary parts if returned alongside text
  let thoughtsSummary: string | null = null;
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const thoughtParts: string[] = [];
  for (const p of parts) {
    if ('thought' in p && p.thought && typeof p.text === 'string' && p.text.trim()) {
      thoughtParts.push(p.text.trim());
    }
  }
  if (thoughtParts.length > 0) {
    thoughtsSummary = thoughtParts.join('\n\n');
  }

  return {
    model: 'gemini-4-carbon',
    thinkingLevel: 'HIGH',
    answerMarkdown: response.text || 'No analysis returned.',
    thoughtsSummary,
  };
}
