/**
 * Seed Query Generator
 *
 * Generates arXiv search queries from seed papers using AI.
 * When users provide seed papers, this extracts their content and
 * generates relevant search queries to find similar papers.
 */

import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ArxivPaper } from './arxiv';

const model = new ChatOpenAI({
  modelName: 'openrouter/sherlock-dash-alpha',
  temperature: 0.7,
  maxTokens: 500,
  configuration: {
    baseURL: 'https://openrouter.ai/api/v1',
  },
});

/**
 * Generate arXiv search queries from seed papers
 *
 * @param seeds - Array of seed papers with title, abstract, categories
 * @returns Array of search query strings
 */
export async function generateQueriesFromSeeds(
  seeds: ArxivPaper[]
): Promise<string[]> {
  if (seeds.length === 0) {
    return [];
  }

  // Extract key information from seed papers
  const seedInfo = seeds.map(paper => ({
    title: paper.title,
    abstract: paper.abstract?.substring(0, 300) || '', // Limit abstract length
    categories: paper.categories.slice(0, 3), // Top 3 categories
  }));

  const systemPrompt = `You are an expert at generating arXiv search queries. Given seed papers, generate 5-7 diverse search queries that will find similar or related papers.

Rules:
- Each query should be 2-5 keywords max
- Focus on technical terms, methods, and concepts
- Vary the queries to cover different aspects (methods, applications, domains)
- Use arXiv-friendly terminology
- Return ONLY the queries, one per line, no numbers or explanations`;

  const humanPrompt = `Seed papers:
${seedInfo.map((s, i) => `
${i + 1}. Title: ${s.title}
   Abstract: ${s.abstract}
   Categories: ${s.categories.join(', ')}
`).join('\n')}

Generate 5-7 arXiv search queries to find similar papers:`;

  try {
    const messages = [
      new SystemMessage(systemPrompt),
      new HumanMessage(humanPrompt),
    ];

    const response = await model.invoke(messages);
    const content = response.content.toString();

    // Parse queries from response (one per line)
    const queries = content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .filter(line => !line.match(/^\d+[\.)]/)) // Remove numbered lines
      .map(line => line.replace(/^[-*•]\s*/, '')) // Remove bullet points
      .slice(0, 7); // Max 7 queries

    console.log('[Seed Query Generator] Generated queries:', queries);

    return queries;
  } catch (error) {
    console.error('[Seed Query Generator] Error:', error);
    // Fallback: use seed titles as queries
    return seeds.map(s => s.title.split(':')[0].trim()).slice(0, 5);
  }
}

/**
 * Generate a single comprehensive query from seeds (for simple use cases)
 */
export async function generateSingleQueryFromSeeds(
  seeds: ArxivPaper[]
): Promise<string> {
  const queries = await generateQueriesFromSeeds(seeds);

  // Combine top queries with OR
  return queries.slice(0, 3).join(' OR ');
}
