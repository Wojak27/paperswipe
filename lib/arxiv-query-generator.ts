import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { createClient } from "./supabase/server";

/**
 * Generate diverse arXiv search queries based on papers in a project
 * Uses OpenAI to analyze paper titles and create relevant search queries
 */
export async function generateArxivQueries(
  projectId: string,
  supabase: any
): Promise<string[]> {
  // Fetch papers from the project (limit to recent 20)
  const { data: projectPapers, error } = await supabase
    .from("project_papers")
    .select("paper_id")
    .eq("project_id", projectId)
    .order("added_at", { ascending: false })
    .limit(20);

  if (error || !projectPapers || projectPapers.length === 0) {
    console.error("[Query Generator] No papers found in project:", error);
    return [];
  }

  const paperIds = projectPapers.map((pp: any) => pp.paper_id);

  // Fetch full paper data
  const { data: papers, error: papersError } = await supabase
    .from("papers")
    .select("title, abstract, categories")
    .in("id", paperIds);

  if (papersError || !papers || papers.length === 0) {
    console.error("[Query Generator] Failed to fetch paper details:", papersError);
    return [];
  }

  // Prepare paper data for LLM
  const paperTitles = papers.map((p: any) => p.title).slice(0, 15);
  const commonCategories = extractCommonCategories(papers);

  console.log(`[Query Generator] Generating queries from ${paperTitles.length} papers`);
  console.log(`[Query Generator] Common categories:`, commonCategories);

  // Call OpenAI to generate queries
  try {
    const model = new ChatOpenAI({
      modelName: "openrouter/sherlock-dash-alpha",
      temperature: 0.7, // Higher temperature for more diverse queries
      configuration: {
        baseURL: 'https://openrouter.ai/api/v1',
      },
    });

    const systemPrompt = `You are an expert research assistant helping to find relevant academic papers on arXiv.

Given a list of paper titles that a researcher has saved, generate 7-10 diverse search queries to find related papers on arXiv.

Guidelines:
1. Create queries that capture the core research themes and topics
2. Use specific technical terms and concepts from the papers
3. Vary the queries to cover different angles and subtopics
4. Keep queries concise (3-8 words typically)
5. Focus on technical content, not paper structure
6. Include both broad and specific queries
7. Use arXiv search syntax when helpful:
   - Use ti: for title search (e.g., "ti:neural networks")
   - Use abs: for abstract search (e.g., "abs:reinforcement learning")
   - Use AND/OR for combining terms
   - Use quotes for exact phrases

Return ONLY a JSON array of query strings, nothing else.

Example output format:
["query 1", "query 2", "query 3", ...]`;

    const userPrompt = `Paper titles from the researcher's project:

${paperTitles.map((title: string, i: number) => `${i + 1}. ${title}`).join("\n")}

${commonCategories.length > 0 ? `\nCommon categories: ${commonCategories.join(", ")}` : ""}

Generate 7-10 diverse arXiv search queries based on these papers.`;

    const response = await model.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(userPrompt),
    ]);

    const content = response.content as string;
    console.log("[Query Generator] LLM response:", content);

    // Parse JSON response
    const queries = JSON.parse(content.trim());

    if (!Array.isArray(queries)) {
      throw new Error("LLM response is not an array");
    }

    console.log(`[Query Generator] Generated ${queries.length} queries`);
    return queries;
  } catch (error) {
    console.error("[Query Generator] Error calling LLM:", error);

    // Fallback: generate simple queries from titles
    return generateFallbackQueries(paperTitles, commonCategories);
  }
}

/**
 * Extract most common categories from papers
 */
function extractCommonCategories(papers: any[]): string[] {
  const categoryCount: Record<string, number> = {};

  papers.forEach((paper) => {
    if (paper.categories && Array.isArray(paper.categories)) {
      paper.categories.forEach((cat: string) => {
        categoryCount[cat] = (categoryCount[cat] || 0) + 1;
      });
    }
  });

  // Return top 3 most common categories
  return Object.entries(categoryCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cat]) => cat);
}

/**
 * Fallback query generation if LLM fails
 * Extracts key terms from titles
 */
function generateFallbackQueries(
  titles: string[],
  categories: string[]
): string[] {
  console.log("[Query Generator] Using fallback query generation");

  const queries: string[] = [];

  // Extract common words (basic approach)
  const words = titles
    .join(" ")
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length > 4); // Filter short words

  // Get unique words
  const uniqueWords = Array.from(new Set(words));

  // Create simple queries from most common terms
  const wordFreq: Record<string, number> = {};
  words.forEach((word) => {
    wordFreq[word] = (wordFreq[word] || 0) + 1;
  });

  const topWords = Object.entries(wordFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);

  // Generate queries
  topWords.slice(0, 5).forEach((word) => {
    queries.push(word);
  });

  // Add category-based queries
  categories.forEach((cat) => {
    queries.push(`cat:${cat}`);
  });

  return queries.slice(0, 8);
}

/**
 * Cache generated queries in database for 24 hours
 */
export async function getCachedOrGenerateQueries(
  projectId: string,
  userId: string
): Promise<string[]> {
  const supabase = await createClient();
  const today = new Date().toISOString().split("T")[0];

  // Check cache first
  const { data: cached } = await supabase
    .from("project_query_cache")
    .select("queries")
    .eq("project_id", projectId)
    .eq("date", today)
    .single();

  if (cached && cached.queries && Array.isArray(cached.queries)) {
    console.log(`[Query Generator] Using cached queries for project ${projectId}`);
    return cached.queries;
  }

  // Generate new queries
  console.log(`[Query Generator] Generating new queries for project ${projectId}`);
  const queries = await generateArxivQueries(projectId, supabase);

  if (queries.length === 0) {
    return [];
  }

  // Store in cache
  await supabase.from("project_query_cache").upsert(
    {
      project_id: projectId,
      user_id: userId,
      date: today,
      queries,
    },
    {
      onConflict: "project_id,date",
    }
  );

  return queries;
}
