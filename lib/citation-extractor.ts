import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

/**
 * Extract citation information from a paper's abstract and title
 * Returns array of arXiv IDs or titles that can be searched
 */
export async function extractCitations(
  title: string,
  abstract: string
): Promise<string[]> {
  try {
    const model = new ChatOpenAI({
      modelName: "gpt-5-nano",
      temperature: 0.1, // Low temperature for accurate extraction
    });

    const systemPrompt = `You are an expert at extracting academic paper citations from text.

Given a paper's title and abstract, identify any referenced works, methods, or models that are likely to be papers.

Guidelines:
1. Look for explicit citations (e.g., "Smith et al. 2023")
2. Look for named methods/models (e.g., "BERT", "ResNet", "Transformer")
3. Look for references to specific techniques or frameworks
4. Extract author names + year when available
5. Extract paper identifiers when mentioned:
   - arXiv IDs (format: YYMM.NNNNN or arXiv:YYMM.NNNNN)
   - DOIs (format: 10.XXXX/...)
   - Other persistent identifiers
6. Focus on foundational and frequently-cited works

Return ONLY a JSON array of strings. Each string should be either:
- An arXiv ID (e.g., "2103.00020")
- A DOI (e.g., "10.1038/nature.2023.123")
- A paper title (e.g., "Attention Is All You Need")
- Author + year (e.g., "Vaswani et al. 2017")

Return an empty array [] if no citations are found.

Example output:
["2103.00020", "10.1038/nature.2023.123", "Attention Is All You Need", "Devlin et al. 2018"]`;

    const userPrompt = `Title: ${title}

Abstract: ${abstract}

Extract any cited works, methods, or models from this paper.`;

    const response = await model.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(userPrompt),
    ]);

    const content = response.content as string;

    // Parse JSON response
    const citations = JSON.parse(content.trim());

    if (!Array.isArray(citations)) {
      console.error("[Citation Extractor] LLM response is not an array:", content);
      return [];
    }

    // Filter out empty strings and duplicates
    const filtered = Array.from(new Set(
      citations
        .filter((c: any) => typeof c === 'string' && c.trim().length > 0)
        .map((c: string) => c.trim())
    ));

    console.log(`[Citation Extractor] Extracted ${filtered.length} citations from "${title.substring(0, 50)}..."`);
    return filtered;
  } catch (error) {
    console.error("[Citation Extractor] Error extracting citations:", error);
    return [];
  }
}

/**
 * Extract citations for multiple papers in batch
 */
export async function extractCitationsBatch(
  papers: Array<{ id: string; title: string; abstract: string }>
): Promise<Map<string, string[]>> {
  const results = new Map<string, string[]>();

  // Process papers sequentially to avoid rate limits
  for (const paper of papers) {
    const citations = await extractCitations(paper.title, paper.abstract);
    results.set(paper.id, citations);

    // Small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  return results;
}

/**
 * Store extracted citations in database
 */
export async function storeCitations(
  paperId: string,
  citations: string[],
  supabase: any
): Promise<void> {
  try {
    const { error } = await supabase
      .from('papers')
      .update({
        cited_papers: citations,
        citations_extracted_at: new Date().toISOString(),
      })
      .eq('id', paperId);

    if (error) {
      console.error(`[Citation Extractor] Failed to store citations for ${paperId}:`, error);
    } else {
      console.log(`[Citation Extractor] Stored ${citations.length} citations for ${paperId}`);
    }
  } catch (error) {
    console.error(`[Citation Extractor] Error storing citations for ${paperId}:`, error);
  }
}

/**
 * Get papers that need citation extraction (haven't been extracted yet)
 */
export async function getPapersNeedingExtraction(
  projectId: string,
  supabase: any,
  limit: number = 10
): Promise<Array<{ id: string; title: string; abstract: string }>> {
  // Get papers in project that haven't had citations extracted
  const { data: projectPapers } = await supabase
    .from('project_papers')
    .select('paper_id')
    .eq('project_id', projectId);

  if (!projectPapers || projectPapers.length === 0) {
    return [];
  }

  const paperIds = projectPapers.map((pp: any) => pp.paper_id);

  // Find papers without extraction timestamp
  const { data: papers } = await supabase
    .from('papers')
    .select('id, title, abstract')
    .in('id', paperIds)
    .is('citations_extracted_at', null)
    .limit(limit);

  return papers || [];
}

/**
 * Extract and store citations for all papers in a project
 */
export async function extractProjectCitations(
  projectId: string,
  supabase: any
): Promise<number> {
  console.log(`[Citation Extractor] Starting extraction for project ${projectId}`);

  // Get papers needing extraction
  const papers = await getPapersNeedingExtraction(projectId, supabase);

  if (papers.length === 0) {
    console.log(`[Citation Extractor] No papers need extraction for project ${projectId}`);
    return 0;
  }

  console.log(`[Citation Extractor] Extracting citations for ${papers.length} papers`);

  // Extract citations
  const results = await extractCitationsBatch(papers);

  // Store results
  for (const [paperId, citations] of results.entries()) {
    await storeCitations(paperId, citations, supabase);
  }

  console.log(`[Citation Extractor] Completed extraction for ${results.size} papers`);
  return results.size;
}
