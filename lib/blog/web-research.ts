import { GoogleGenAI } from '@google/genai';

export interface WebSource {
  title: string;
  url: string;
}

export interface ResearchResult {
  research: string;
  sources: WebSource[];
}

/**
 * Research a topic using Gemini with Google Search grounding.
 * Returns a research brief with source URLs for citation.
 */
export async function researchTopic(keyword: string, outline?: string): Promise<ResearchResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('[WebResearch] No GEMINI_API_KEY configured, skipping research');
    return { research: '', sources: [] };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const outlineContext = outline
      ? `\n\nThe article will cover these sections:\n${outline}`
      : '';

    const prompt = `Research the following topic thoroughly for a blog article: "${keyword}"${outlineContext}

Provide a comprehensive research brief including:
1. Key facts, statistics, and recent findings about this topic
2. Expert opinions and notable research
3. Practical insights and actionable information
4. Any relevant trends or developments

For each key finding, note where the information comes from.
Be thorough and factual. Include specific numbers and data points where available.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || '';

    // Extract grounding sources from metadata
    const sources: WebSource[] = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;

    if (chunks) {
      for (const chunk of chunks) {
        if (chunk.web?.uri) {
          sources.push({
            title: chunk.web.title || chunk.web.uri,
            url: chunk.web.uri,
          });
        }
      }
    }

    // Deduplicate sources by URL
    const seen = new Set<string>();
    const uniqueSources = sources.filter((s) => {
      if (seen.has(s.url)) return false;
      seen.add(s.url);
      return true;
    });

    console.log(`[WebResearch] Found ${uniqueSources.length} sources for "${keyword}"`);

    return { research: text, sources: uniqueSources };
  } catch (error) {
    console.error('[WebResearch] Error:', error);
    return { research: '', sources: [] };
  }
}
