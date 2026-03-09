// Blog content generation using Gemini 3 Flash via @google/genai SDK

import { GoogleGenAI } from '@google/genai';
import type { ResearchResult } from './web-research';

export interface LLMResult {
  content: string;
  tokens: number;
  cost: number;
}

export interface ArticleOutline {
  title: string;
  slug: string;
  angle: string;
  targetWordCount: number;
  sections: { heading: string; subheadings?: string[]; keyPoints: string[] }[];
  imagePrompt: string;
}

const DEFAULT_MODEL = 'gemini-2.5-flash-preview-05-20';

// Approximate cost per 1M tokens (input / output) — used for tracking
const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash-preview-05-20': { input: 0.15, output: 0.6 },
  'gemini-2.5-pro-preview-05-06': { input: 1.25, output: 10.0 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
};

export class BlogContentLLM {
  private ai: GoogleGenAI;
  private model: string;

  constructor(apiKey?: string, model?: string) {
    const key = apiKey || process.env.GEMINI_API_KEY || '';
    if (!key) {
      throw new Error('GEMINI_API_KEY not configured');
    }
    this.ai = new GoogleGenAI({ apiKey: key });
    this.model = model || DEFAULT_MODEL;
  }

  private calculateCost(inputTokens: number, outputTokens: number): number {
    const costs = MODEL_COSTS[this.model] || { input: 0.5, output: 3.0 };
    return (
      (inputTokens / 1_000_000) * costs.input +
      (outputTokens / 1_000_000) * costs.output
    );
  }

  getModel(): string {
    return this.model;
  }

  private toResult(response: any): LLMResult {
    const text = response.text || '';
    const input = response.usageMetadata?.promptTokenCount || 0;
    const output = response.usageMetadata?.candidatesTokenCount || 0;
    return {
      content: text,
      tokens: input + output,
      cost: this.calculateCost(input, output),
    };
  }

  /** Step 1: Generate an article outline from a keyword. */
  async generateOutline(
    keyword: string,
    existingPostSlugs: { slug: string; title: string }[],
  ): Promise<{ outline: ArticleOutline } & LLMResult> {
    const internalLinksContext = existingPostSlugs
      .slice(0, 30)
      .map((p) => `- /blog/${p.slug} — "${p.title}"`)
      .join('\n');

    const prompt = `You are an expert science and research writer. Generate a detailed article outline for the following topic.

Target keyword: "${keyword}"

Existing blog posts you can link to internally:
${internalLinksContext}

Return ONLY valid JSON with this exact structure (no markdown, no extra text):
{
  "title": "Clear, descriptive title containing the target keyword",
  "slug": "url-safe-slug",
  "angle": "The unique angle or perspective for this article",
  "targetWordCount": 2000,
  "sections": [
    {
      "heading": "H2 heading text",
      "subheadings": ["Optional H3 subheading"],
      "keyPoints": ["Key point to cover", "Another point"]
    }
  ],
  "imagePrompt": "Detailed prompt for generating a hero image"
}

Rules:
- Title MUST contain the target keyword naturally
- Include 4-6 H2 sections
- Target 1500-2500 words
- Angle should be unique — not generic "ultimate guide" content
- Focus on being genuinely useful and informative to researchers
- Image prompt should describe an abstract, modern illustration (no text, dark background, vibrant accents)`;

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: prompt,
    });

    const llmResult = this.toResult(response);

    const outline: ArticleOutline = JSON.parse(
      llmResult.content.replace(/```json\n?/g, '').replace(/```\n?$/g, ''),
    );

    return { outline, ...llmResult };
  }

  /** Step 2: Generate the full article from the outline, with optional web research context. */
  async generateArticle(
    keyword: string,
    outline: ArticleOutline,
    existingPostSlugs: { slug: string; title: string }[],
    research?: ResearchResult,
  ): Promise<LLMResult> {
    const internalLinksContext = existingPostSlugs
      .slice(0, 30)
      .map((p) => `- [${p.title}](/blog/${p.slug})`)
      .join('\n');

    const outlineText = outline.sections
      .map((s) => {
        let text = `## ${s.heading}\n`;
        if (s.subheadings) {
          text += s.subheadings.map((h) => `### ${h}`).join('\n') + '\n';
        }
        text += `Key points: ${s.keyPoints.join('; ')}`;
        return text;
      })
      .join('\n\n');

    let researchContext = '';
    let citationRules = '';
    const hasSources = research?.sources && research.sources.length > 0;

    if (research?.research) {
      researchContext = `

## Web Research (use this to write an informed, factual article)

${research.research}`;

      if (hasSources) {
        const sourcesText = research.sources
          .map((s, i) => `[${i + 1}] ${s.title} — ${s.url}`)
          .join('\n');

        researchContext += `

## Available Sources (cite ONLY these using numbered references [1], [2], etc.)

${sourcesText}`;

        citationRules = `
6. Where you reference facts from the web research, use numbered citations like [1], [2] that match the source list above
7. End with a "## References" section listing ONLY the sources from the list above that you actually cited — use the exact URLs provided, do NOT invent URLs`;
      }
    }

    if (!citationRules) {
      citationRules = `
6. Do NOT include any external links or URLs — you have no verified sources to cite
7. Do NOT include a References section`;
    }

    const prompt = `Write a complete, informative article on the following topic.

Target keyword: "${keyword}"
Article title: "${outline.title}"
Angle: ${outline.angle}
Target word count: ${outline.targetWordCount}

Outline:
${outlineText}

Internal links you should naturally incorporate (use 2-4):
${internalLinksContext}
${researchContext}

Rules:
1. Write in markdown format
2. Start with an engaging intro that includes the target keyword in the first 100 words
3. Use the H2/H3 structure from the outline
4. Write in an authoritative but approachable academic style — objective, factual, and useful to researchers
5. Include the target keyword naturally 3-5 times throughout${citationRules}
8. Do NOT include promotional language, calls to action, or product endorsements
9. Do NOT include the title as an H1 — it's added separately
10. Do NOT wrap the output in code fences — return raw markdown only
11. NEVER invent or fabricate URLs — only use URLs explicitly provided to you`;

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: prompt,
    });

    return this.toResult(response);
  }

  /** Chat for admin review — edit article via conversation. */
  async reviewChat(
    articleContent: string,
    targetKeyword: string,
    message: string,
    history: { role: 'user' | 'assistant'; content: string }[],
  ): Promise<LLMResult> {
    const systemPrompt = `You are an expert editorial assistant reviewing a blog article for PaperSwipe.

Target keyword: "${targetKeyword}"

Current article content:
---
${articleContent.slice(0, 12000)}
---

Help the admin review and improve this article. When suggesting edits, use this format:

**Suggested edit:**
\`\`\`
ORIGINAL: [the original text to replace]
REPLACEMENT: [the new text]
\`\`\`

You can suggest multiple edits. Be specific about what to change and why.
Keep suggestions concise and actionable.`;

    // Build conversation: system prompt as first user message, then history, then new message
    const contents: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];

    // Map history roles: 'assistant' → 'model' for Gemini
    for (const h of history) {
      contents.push({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.content }],
      });
    }

    // Add the new message
    contents.push({
      role: 'user',
      parts: [{ text: message }],
    });

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents,
      config: {
        systemInstruction: systemPrompt,
      },
    });

    return this.toResult(response);
  }
}

// Singleton per model
const instances = new Map<string, BlogContentLLM>();

export function getBlogLLM(model?: string): BlogContentLLM {
  const key = model || DEFAULT_MODEL;
  let instance = instances.get(key);
  if (!instance) {
    instance = new BlogContentLLM(undefined, model);
    instances.set(key, instance);
  }
  return instance;
}

/** List available models for the admin UI. */
export async function listAvailableModels(): Promise<{ id: string; name: string }[]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return [];
  const ai = new GoogleGenAI({ apiKey: key });
  const result = await ai.models.list();
  const models: { id: string; name: string }[] = [];
  const items = (result as any).page || (result as any).models || [];
  for (const m of items) {
    const id = (m.name || '').replace('models/', '');
    if (id.includes('gemini') && !id.includes('embedding')) {
      models.push({ id, name: m.displayName || id });
    }
  }
  return models;
}
