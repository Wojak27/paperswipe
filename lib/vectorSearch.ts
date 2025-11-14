import { OpenAIEmbeddings } from '@langchain/openai';
import { createClient, createServiceClient } from '@/lib/supabase/server';

/**
 * Vector Search Service using LangChain + OpenAI embeddings
 * Provides semantic search over saved papers for Pro users
 */
export class VectorSearchService {
  private embeddings: OpenAIEmbeddings;

  constructor() {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: process.env.OPENAI_API_KEY,
      modelName: 'text-embedding-3-small',
      dimensions: 1536,
    });
  }

  /**
   * Generate and store embedding for a single paper
   * Uses service client to bypass RLS policies for system operations
   */
  async embedPaper(paperId: string, title: string, abstract: string): Promise<void> {
    const text = `${title}\n\n${abstract || ''}`;

    try {
      const embedding = await this.embeddings.embedQuery(text);

      // Use service client to bypass RLS for system embedding operations
      const supabase = await createServiceClient();
      const { error } = await supabase
        .from('paper_embeddings')
        .upsert({
          paper_id: paperId,
          embedding: JSON.stringify(embedding), // Store as JSON for pgvector
          model_version: 'text-embedding-3-small',
          updated_at: new Date().toISOString(),
        });

      if (error) {
        console.error(`Failed to store embedding for ${paperId}:`, error);
        throw error;
      }
    } catch (error) {
      console.error(`Error generating embedding for ${paperId}:`, error);
      throw error;
    }
  }

  /**
   * Batch embed multiple papers (for efficiency)
   */
  async embedPapers(papers: Array<{ id: string; title: string; abstract: string }>): Promise<number> {
    let successCount = 0;

    // Process in batches of 10 to avoid rate limits
    const batchSize = 10;
    for (let i = 0; i < papers.length; i += batchSize) {
      const batch = papers.slice(i, i + batchSize);

      await Promise.all(
        batch.map(async (paper) => {
          try {
            await this.embedPaper(paper.id, paper.title, paper.abstract);
            successCount++;
          } catch (error) {
            console.error(`Failed to embed paper ${paper.id}`);
          }
        })
      );

      // Small delay between batches to respect rate limits
      if (i + batchSize < papers.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return successCount;
  }

  /**
   * Find papers similar to user's saved papers using vector search
   * Returns paper IDs ranked by semantic similarity
   */
  async searchSimilarPapers(
    userId: string,
    limit: number = 20,
    excludePaperIds: string[] = []
  ): Promise<string[]> {
    const supabase = await createClient();

    // Get user's recent hot/bookmarked papers (last 10)
    const { data: userPapers } = await supabase
      .from('interactions')
      .select('paper_id')
      .eq('user_id', userId)
      .in('action', ['hot', 'bookmark'])
      .order('created_at', { ascending: false })
      .limit(10);

    if (!userPapers || userPapers.length === 0) {
      console.log('No user papers found for similarity search');
      return [];
    }

    const paperIds = userPapers.map(p => p.paper_id);

    // Get embeddings for user's papers
    const { data: userEmbeddings } = await supabase
      .from('paper_embeddings')
      .select('embedding')
      .in('paper_id', paperIds);

    if (!userEmbeddings || userEmbeddings.length === 0) {
      console.log('No embeddings found for user papers');
      return [];
    }

    // Parse embeddings from JSON
    const embeddings = userEmbeddings.map(e =>
      typeof e.embedding === 'string' ? JSON.parse(e.embedding) : e.embedding
    );

    // Average user's paper embeddings to create user profile vector
    const avgEmbedding = this.averageEmbeddings(embeddings);

    // Find similar papers using cosine similarity
    const { data: similarPapers, error } = await supabase
      .rpc('match_papers', {
        query_embedding: avgEmbedding,
        match_threshold: 0.7,
        match_count: limit * 2, // Get more to filter
      });

    if (error) {
      console.error('Error in vector search:', error);
      return [];
    }

    if (!similarPapers || similarPapers.length === 0) {
      return [];
    }

    // Filter out excluded papers and user's own papers
    const excludeSet = new Set([...excludePaperIds, ...paperIds]);

    return similarPapers
      .filter((p: any) => !excludeSet.has(p.paper_id))
      .slice(0, limit)
      .map((p: any) => p.paper_id);
  }

  /**
   * Get papers similar to a specific paper (for "related papers" feature)
   */
  async findRelatedPapers(
    paperId: string,
    limit: number = 10,
    excludePaperIds: string[] = []
  ): Promise<string[]> {
    const supabase = await createClient();

    // Get embedding for the query paper
    const { data: paperEmbedding } = await supabase
      .from('paper_embeddings')
      .select('embedding')
      .eq('paper_id', paperId)
      .single();

    if (!paperEmbedding) {
      console.log(`No embedding found for paper ${paperId}`);
      return [];
    }

    const embedding = typeof paperEmbedding.embedding === 'string'
      ? JSON.parse(paperEmbedding.embedding)
      : paperEmbedding.embedding;

    // Find similar papers
    const { data: similarPapers, error } = await supabase
      .rpc('match_papers', {
        query_embedding: embedding,
        match_threshold: 0.75, // Higher threshold for "related" papers
        match_count: limit + 1, // +1 to exclude self
      });

    if (error || !similarPapers) {
      console.error('Error finding related papers:', error);
      return [];
    }

    const excludeSet = new Set([paperId, ...excludePaperIds]);

    return similarPapers
      .filter((p: any) => !excludeSet.has(p.paper_id))
      .slice(0, limit)
      .map((p: any) => p.paper_id);
  }

  /**
   * Average multiple embeddings into a single vector
   * Useful for creating a "user profile" from multiple papers
   */
  private averageEmbeddings(embeddings: number[][]): number[] {
    if (embeddings.length === 0) {
      throw new Error('Cannot average zero embeddings');
    }

    const dim = embeddings[0].length;
    const avg = new Array(dim).fill(0);

    // Sum all embeddings
    for (const emb of embeddings) {
      if (emb.length !== dim) {
        throw new Error('Embedding dimension mismatch');
      }
      for (let i = 0; i < dim; i++) {
        avg[i] += emb[i];
      }
    }

    // Normalize to unit vector (L2 norm)
    const norm = Math.sqrt(avg.reduce((sum, val) => sum + val * val, 0));

    if (norm === 0) {
      throw new Error('Zero-length embedding vector');
    }

    return avg.map(val => val / norm);
  }

  /**
   * Check if embeddings exist for a paper
   */
  async hasEmbedding(paperId: string): Promise<boolean> {
    const supabase = await createClient();
    const { data } = await supabase
      .from('paper_embeddings')
      .select('paper_id')
      .eq('paper_id', paperId)
      .single();

    return !!data;
  }

  /**
   * Get embedding statistics (for admin/debugging)
   */
  async getEmbeddingStats(): Promise<{
    total: number;
    byModel: Record<string, number>;
  }> {
    const supabase = await createClient();

    const { count } = await supabase
      .from('paper_embeddings')
      .select('*', { count: 'exact', head: true });

    const { data: byModel } = await supabase
      .from('paper_embeddings')
      .select('model_version')
      .throwOnError();

    const modelCounts: Record<string, number> = {};
    (byModel || []).forEach(row => {
      modelCounts[row.model_version] = (modelCounts[row.model_version] || 0) + 1;
    });

    return {
      total: count || 0,
      byModel: modelCounts,
    };
  }
}

// Singleton instance for reuse
let vectorSearchInstance: VectorSearchService | null = null;

export function getVectorSearchService(): VectorSearchService {
  if (!vectorSearchInstance) {
    vectorSearchInstance = new VectorSearchService();
  }
  return vectorSearchInstance;
}
