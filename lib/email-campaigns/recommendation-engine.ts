// Recommendation Engine - Selects personalized papers for email campaigns

import { createClient } from '@/lib/supabase/server';
import { getLLM } from '@/lib/llm/openrouter';
import { UserInterestProfile } from './user-analyzer';

export interface PersonalizedRecommendation {
  paperId: string;
  title: string;
  authors: string[];
  abstract: string;
  categories: string[];
  relevanceReason: string;
  keyInsight: string;
  relevanceScore: number;
  arxivUrl: string;
}

export interface RecommendationResult {
  recommendations: PersonalizedRecommendation[];
  tokensUsed: number;
  llmCost: number;
}

export class RecommendationEngine {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  // Generate personalized recommendations for a user
  async generateRecommendations(
    userProfile: UserInterestProfile,
    count: number = 10
  ): Promise<RecommendationResult> {
    // If user has no profile, return trending papers
    if (userProfile.confidenceScore < 0.3) {
      return await this.getTrendingPapers(count);
    }

    // Get candidate papers based on user's categories and keywords
    const candidatePapers = await this.getCandidatePapers(userProfile);

    if (candidatePapers.length === 0) {
      return await this.getTrendingPapers(count);
    }

    // Use LLM to select and personalize papers
    try {
      const llm = getLLM();
      const result = await llm.selectPersonalizedPapers(
        {
          interests: userProfile.interests,
          keywords: userProfile.keywords,
          researchFocus: userProfile.researchFocus,
        },
        candidatePapers,
        count
      );

      // Enrich with full paper data
      const recommendations: PersonalizedRecommendation[] = result.selectedPapers.map(selected => {
        const paper = candidatePapers.find(p => p.id === selected.paperId);
        if (!paper) return null;

        return {
          paperId: paper.id,
          title: paper.title,
          authors: paper.authors,
          abstract: paper.abstract || '',
          categories: paper.categories || [],
          relevanceReason: selected.relevanceReason,
          keyInsight: selected.keyInsight,
          relevanceScore: selected.relevanceScore,
          arxivUrl: paper.arxiv_id ? `https://arxiv.org/abs/${paper.arxiv_id}` : '',
        };
      }).filter((r): r is PersonalizedRecommendation => r !== null);

      return {
        recommendations,
        tokensUsed: result.tokens,
        llmCost: result.cost,
      };
    } catch (error) {
      console.error('Error generating recommendations:', error);
      // Fallback to trending papers
      return await this.getTrendingPapers(count);
    }
  }

  // Get candidate works based on user profile
  private async getCandidatePapers(userProfile: UserInterestProfile): Promise<any[]> {
    const supabase = await this.supabase;

    // Get works from the last 30 days that match user's categories
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // First, try to get works the user hasn't interacted with
    const { data: userInteractions } = await supabase
      .from('work_interactions')
      .select('work_id')
      .eq('user_id', userProfile.userId);

    const interactedWorkIds = userInteractions?.map(i => i.work_id) || [];

    let query = supabase
      .from('works')
      .select('id, title, abstract, publication_date, openalex_data')
      .gte('publication_date', thirtyDaysAgo.toISOString())
      .order('publication_date', { ascending: false })
      .limit(100);

    // Filter out works user has already interacted with
    if (interactedWorkIds.length > 0) {
      query = query.not('id', 'in', `(${interactedWorkIds.join(',')})`);
    }

    const { data: works, error } = await query;

    if (error || !works) {
      console.error('Error fetching candidate works:', error);
      return [];
    }

    // Extract authors and categories from openalex_data and filter
    const enrichedWorks = works.map(work => {
      const openalexData = work.openalex_data as any;
      const authors = openalexData?.authorships?.map((a: any) => a.author?.display_name).filter(Boolean) || [];
      const topics = openalexData?.topics?.map((t: any) => t.display_name) || [];
      return {
        ...work,
        authors,
        categories: topics,
        arxiv_id: null, // OpenAlex works don't have arXiv IDs directly
      };
    });

    // Filter works that match user's categories or keywords
    const filtered = enrichedWorks.filter(work => {
      const workCategories = work.categories || [];
      const workText = `${work.title} ${work.abstract || ''}`.toLowerCase();

      // Match categories/topics
      const categoryMatch = workCategories.some((cat: string) =>
        userProfile.preferredCategories.some((userCat: string) =>
          cat.toLowerCase().includes(userCat.toLowerCase()) ||
          userCat.toLowerCase().includes(cat.toLowerCase())
        )
      );

      // Match keywords
      const keywordMatch = userProfile.keywords.some(keyword =>
        workText.includes(keyword.toLowerCase())
      );

      return categoryMatch || keywordMatch;
    });

    return filtered.length > 0 ? filtered : enrichedWorks.slice(0, 50);
  }

  // Fallback: Get trending works when no profile available
  private async getTrendingPapers(count: number): Promise<RecommendationResult> {
    const supabase = await this.supabase;

    const { data: works, error } = await supabase
      .from('works')
      .select('id, title, abstract, openalex_data')
      .order('created_at', { ascending: false })
      .limit(count);

    if (error || !works) {
      return {
        recommendations: [],
        tokensUsed: 0,
        llmCost: 0,
      };
    }

    const recommendations: PersonalizedRecommendation[] = works.map(work => {
      const openalexData = work.openalex_data as any;
      const authors = openalexData?.authorships?.map((a: any) => a.author?.display_name).filter(Boolean) || [];
      const topics = openalexData?.topics?.map((t: any) => t.display_name) || [];

      return {
        paperId: work.id,
        title: work.title,
        authors: authors,
        abstract: work.abstract || '',
        categories: topics,
        relevanceReason: 'Recently published and trending',
        keyInsight: 'New research worth exploring',
        relevanceScore: 7,
        arxivUrl: '', // OpenAlex works may not have direct arXiv URLs
      };
    });

    return {
      recommendations,
      tokensUsed: 0,
      llmCost: 0,
    };
  }

  // Batch generate recommendations for multiple users
  async batchGenerateRecommendations(
    userProfiles: Map<string, UserInterestProfile>,
    count: number = 10
  ): Promise<Map<string, RecommendationResult>> {
    const results = new Map<string, RecommendationResult>();

    // Process in batches to avoid overwhelming the LLM
    const userIds = Array.from(userProfiles.keys());
    const batchSize = 5;

    for (let i = 0; i < userIds.length; i += batchSize) {
      const batch = userIds.slice(i, i + batchSize);

      const batchResults = await Promise.all(
        batch.map(async userId => {
          const profile = userProfiles.get(userId)!;
          try {
            const result = await this.generateRecommendations(profile, count);
            return { userId, result };
          } catch (error) {
            console.error(`Error generating recommendations for user ${userId}:`, error);
            return { userId, result: { recommendations: [], tokensUsed: 0, llmCost: 0 } };
          }
        })
      );

      batchResults.forEach(({ userId, result }) => {
        results.set(userId, result);
      });

      // Delay between batches
      if (i + batchSize < userIds.length) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    return results;
  }
}
