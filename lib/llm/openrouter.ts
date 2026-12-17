// LLM service for email personalization (any provider; see lib/ai/config.ts)
import { resolveLLMConfig, type LLMConfig } from '@/lib/ai/config';
import { createChatCompletion } from './openai-compatible';

interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LLMResponse {
  content: string;
  tokens: number;
  cost: number;
}

/**
 * Email-personalization LLM. Despite the historical name it works with any
 * provider: configured via AI_EMAIL_PROVIDER / AI_PROVIDER (lib/ai/config.ts),
 * defaulting to OpenRouter + Claude 3.5 Sonnet.
 */
export class OpenRouterLLM {
  private cfg: LLMConfig;

  constructor() {
    this.cfg = resolveLLMConfig('email');
  }

  async chat(
    messages: OpenRouterMessage[],
    options?: {
      temperature?: number;
      maxTokens?: number;
    }
  ): Promise<LLMResponse> {
    try {
      const result = await createChatCompletion(this.cfg, messages, {
        temperature: options?.temperature ?? 0.7,
        maxTokens: options?.maxTokens ?? 2000,
      });

      const tokens = result.tokens;
      // Rough cost estimate (~$10 per million tokens, a hosted mid-tier model).
      // Local engines cost nothing.
      const cost = this.cfg.local ? 0 : (tokens / 1000000) * 10;

      return {
        content: result.text,
        tokens,
        cost,
      };
    } catch (error) {
      console.error(`Email LLM error (${this.cfg.provider}):`, error);
      throw error;
    }
  }

  // Generate user interest profile from their swipe history
  async generateUserInterestProfile(papers: {
    title: string;
    abstract?: string;
    categories?: string[];
    interaction: 'liked' | 'saved' | 'skipped';
  }[]): Promise<{
    interests: string[];
    keywords: string[];
    categories: string[];
    researchFocus: string;
    confidence: number;
  }> {
    const likedPapers = papers.filter(p => p.interaction === 'liked' || p.interaction === 'saved');

    if (likedPapers.length === 0) {
      return {
        interests: [],
        keywords: [],
        categories: [],
        researchFocus: 'Not enough data to determine research interests yet.',
        confidence: 0,
      };
    }

    const papersList = likedPapers.slice(0, 20).map((p, i) =>
      `${i + 1}. "${p.title}"\n   Abstract: ${p.abstract?.substring(0, 300) || 'N/A'}...\n   Categories: ${p.categories?.join(', ') || 'N/A'}`
    ).join('\n\n');

    const prompt = `You are analyzing a researcher's paper preferences to understand their research interests.

Based on these ${likedPapers.length} papers the user liked or saved:

${papersList}

Generate a detailed research interest profile. Return ONLY valid JSON with this exact structure (no markdown, no extra text):

{
  "interests": ["topic1", "topic2", "topic3"],
  "keywords": ["keyword1", "keyword2", "keyword3"],
  "categories": ["category1", "category2"],
  "researchFocus": "A 2-3 sentence summary of their research focus and interests",
  "confidence": 0.85
}

Include:
- interests: 3-5 main research areas/topics
- keywords: 5-10 specific technical terms or methodologies
- categories: 2-4 broad academic categories
- researchFocus: Brief narrative description
- confidence: 0.0-1.0 score based on data quality and consistency`;

    const response = await this.chat([
      { role: 'user', content: prompt }
    ], {
      temperature: 0.3, // Lower temperature for more consistent output
      maxTokens: 1000,
    });

    try {
      // Extract JSON from response (handle potential markdown wrappers)
      let jsonStr = response.content.trim();
      if (jsonStr.startsWith('```json')) {
        jsonStr = jsonStr.replace(/```json\n?/g, '').replace(/```\n?$/g, '');
      } else if (jsonStr.startsWith('```')) {
        jsonStr = jsonStr.replace(/```\n?/g, '');
      }

      const profile = JSON.parse(jsonStr);
      return profile;
    } catch (error) {
      console.error('Failed to parse LLM response:', response.content);
      throw new Error('Failed to parse interest profile from LLM');
    }
  }

  // Select and personalize papers for a user
  async selectPersonalizedPapers(
    userProfile: {
      interests: string[];
      keywords: string[];
      researchFocus: string;
    },
    candidatePapers: {
      id: string;
      title: string;
      abstract?: string;
      authors: string[];
      categories?: string[];
    }[],
    count: number = 10
  ): Promise<{
    selectedPapers: {
      paperId: string;
      relevanceReason: string;
      keyInsight: string;
      relevanceScore: number;
    }[];
    tokens: number;
    cost: number;
  }> {
    const papersList = candidatePapers.slice(0, 50).map((p, i) =>
      `[${i}] "${p.title}" by ${p.authors.slice(0, 3).join(', ')}${p.authors.length > 3 ? ' et al.' : ''}\n    Abstract: ${p.abstract?.substring(0, 250) || 'N/A'}...\n    Categories: ${p.categories?.join(', ') || 'N/A'}`
    ).join('\n\n');

    const prompt = `You are recommending research papers to a user with these interests:

Research Focus: ${userProfile.researchFocus}
Main Interests: ${userProfile.interests.join(', ')}
Keywords: ${userProfile.keywords.join(', ')}

From these candidate papers, select the ${count} MOST relevant ones:

${papersList}

Return ONLY valid JSON (no markdown, no extra text) with this structure:

{
  "selectedPapers": [
    {
      "paperId": 0,
      "relevanceReason": "Why this matches their interests (1 sentence)",
      "keyInsight": "Main finding or contribution (1 sentence)",
      "relevanceScore": 9
    }
  ]
}

- paperId: The paper index from the list above [0-${candidatePapers.length - 1}]
- relevanceReason: Explain connection to user's interests
- keyInsight: Highlight the key contribution
- relevanceScore: 1-10 score
- Select exactly ${count} papers, ordered by relevance`;

    const response = await this.chat([
      { role: 'user', content: prompt }
    ], {
      temperature: 0.4,
      maxTokens: 2000,
    });

    try {
      let jsonStr = response.content.trim();
      if (jsonStr.startsWith('```json')) {
        jsonStr = jsonStr.replace(/```json\n?/g, '').replace(/```\n?$/g, '');
      } else if (jsonStr.startsWith('```')) {
        jsonStr = jsonStr.replace(/```\n?/g, '');
      }

      const result = JSON.parse(jsonStr);

      // Map paper indices to IDs
      const selectedPapers = result.selectedPapers.map((p: any) => ({
        ...p,
        paperId: candidatePapers[p.paperId]?.id || '',
      })).filter((p: any) => p.paperId); // Remove invalid indices

      return {
        selectedPapers: selectedPapers.slice(0, count),
        tokens: response.tokens,
        cost: response.cost,
      };
    } catch (error) {
      console.error('Failed to parse LLM response:', response.content);
      throw new Error('Failed to parse paper recommendations from LLM');
    }
  }

  // Generate engaging email subject line
  async generateSubjectLine(
    userName: string,
    topInterest: string
  ): Promise<string> {
    const prompt = `Generate a compelling, personalized email subject line for a weekly research paper recommendation email.

User name: ${userName}
Top research interest: ${topInterest}

Requirements:
- Engaging and personal
- Reference their research interest
- Create curiosity
- 50-70 characters
- NO emojis

Return ONLY the subject line, nothing else.`;

    const response = await this.chat([
      { role: 'user', content: prompt }
    ], {
      temperature: 0.8,
      maxTokens: 100,
    });

    return response.content.trim().replace(/^["']|["']$/g, '');
  }
}

// Singleton instance
let llmInstance: OpenRouterLLM | null = null;

export function getLLM(): OpenRouterLLM {
  if (!llmInstance) {
    llmInstance = new OpenRouterLLM();
  }
  return llmInstance;
}
