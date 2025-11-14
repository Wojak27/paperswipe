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
      temperature: 1, // Low temperature for accurate extraction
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
 * Extract citations for multiple papers in batch with error handling
 */
export async function extractCitationsBatch(
  papers: Array<{ id: string; title: string; abstract: string }>,
  supabase: any
): Promise<{ successes: Map<string, string[]>; failures: Map<string, string> }> {
  const successes = new Map<string, string[]>();
  const failures = new Map<string, string>();

  // Process papers sequentially to avoid rate limits
  for (const paper of papers) {
    try {
      const citations = await extractCitations(paper.title, paper.abstract);
      successes.set(paper.id, citations);

      // Store successful extraction
      await storeCitations(paper.id, citations, supabase);
    } catch (error: any) {
      const errorMsg = error?.message || 'Unknown error during extraction';
      console.error(`[Citation Extractor] Failed to extract citations for ${paper.id}:`, errorMsg);
      failures.set(paper.id, errorMsg);

      // Store error in database
      await storeExtractionError(paper.id, errorMsg, supabase);
    }

    // Small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  return { successes, failures };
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
        citation_extraction_error: null, // Clear any previous errors
        citation_extraction_attempts: 0, // Reset attempts on success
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
 * Store extraction error in database
 */
export async function storeExtractionError(
  paperId: string,
  errorMessage: string,
  supabase: any
): Promise<void> {
  try {
    // Get current attempt count
    const { data: paper } = await supabase
      .from('papers')
      .select('citation_extraction_attempts')
      .eq('id', paperId)
      .single();

    const currentAttempts = paper?.citation_extraction_attempts || 0;

    const { error } = await supabase
      .from('papers')
      .update({
        citation_extraction_error: errorMessage,
        citation_extraction_attempts: currentAttempts + 1,
        citations_extracted_at: new Date().toISOString(), // Mark as attempted
      })
      .eq('id', paperId);

    if (error) {
      console.error(`[Citation Extractor] Failed to store error for ${paperId}:`, error);
    } else {
      console.log(`[Citation Extractor] Stored error for ${paperId} (attempt ${currentAttempts + 1})`);
    }
  } catch (error) {
    console.error(`[Citation Extractor] Error storing extraction error for ${paperId}:`, error);
  }
}

/**
 * Get papers that need citation extraction (haven't been extracted yet or need retry)
 */
export async function getPapersNeedingExtraction(
  projectId: string,
  supabase: any,
  limit: number = 10
): Promise<Array<{ id: string; title: string; abstract: string }>> {
  // Get papers in project
  const { data: projectPapers } = await supabase
    .from('project_papers')
    .select('paper_id')
    .eq('project_id', projectId);

  if (!projectPapers || projectPapers.length === 0) {
    return [];
  }

  const paperIds = projectPapers.map((pp: any) => pp.paper_id);

  // Find papers that need extraction:
  // 1. Never extracted (citations_extracted_at IS NULL)
  // 2. Had errors more than 24 hours ago (retry after cooldown)
  // 3. Have empty cited_papers array despite being marked as extracted (silent failure)
  // 4. Haven't exceeded max attempts (< 3)

  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { data: papers } = await supabase
    .from('papers')
    .select('id, title, abstract, citations_extracted_at, citation_extraction_error, citation_extraction_attempts, cited_papers')
    .in('id', paperIds)
    .or(`citations_extracted_at.is.null,and(citation_extraction_error.not.is.null,citations_extracted_at.lt.${oneDayAgo})`)
    .lt('citation_extraction_attempts', 3) // Don't retry more than 3 times
    .limit(limit);

  // Also include papers with empty cited_papers arrays that were marked as extracted
  const { data: silentFailures } = await supabase
    .from('papers')
    .select('id, title, abstract')
    .in('id', paperIds)
    .not('citations_extracted_at', 'is', null)
    .is('citation_extraction_error', null)
    .eq('cited_papers', '{}') // Empty array
    .limit(Math.max(limit - (papers?.length || 0), 0));

  const allPapers = [...(papers || []), ...(silentFailures || [])];

  console.log(`[Citation Extractor] Found ${allPapers.length} papers needing extraction (${papers?.length || 0} new/retry, ${silentFailures?.length || 0} silent failures)`);

  return allPapers.slice(0, limit);
}

/**
 * Extract and store citations for all papers in a project
 */
export async function extractProjectCitations(
  projectId: string,
  supabase: any
): Promise<{ successCount: number; failureCount: number; errors: string[] }> {
  console.log(`[Citation Extractor] Starting extraction for project ${projectId}`);

  // Get papers needing extraction
  const papers = await getPapersNeedingExtraction(projectId, supabase);

  if (papers.length === 0) {
    console.log(`[Citation Extractor] No papers need extraction for project ${projectId}`);
    return { successCount: 0, failureCount: 0, errors: [] };
  }

  console.log(`[Citation Extractor] Extracting citations for ${papers.length} papers`);

  // Extract citations (batch function now handles storage and errors internally)
  const { successes, failures } = await extractCitationsBatch(papers, supabase);

  const errorMessages = Array.from(failures.entries()).map(
    ([paperId, error]) => `${paperId}: ${error}`
  );

  console.log(
    `[Citation Extractor] Completed: ${successes.size} successful, ${failures.size} failed`
  );

  return {
    successCount: successes.size,
    failureCount: failures.size,
    errors: errorMessages,
  };
}
