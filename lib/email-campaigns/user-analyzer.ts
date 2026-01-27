// User Analysis Engine - Extracts research interests from user behavior

import { createClient } from '@/lib/supabase/server';
import { getLLM } from '@/lib/llm/openrouter';

export interface UserInterestProfile {
  userId: string;
  interests: string[];
  keywords: string[];
  preferredCategories: string[];
  researchFocus: string;
  confidenceScore: number;
  lastAnalyzedAt: Date;
  totalPapersAnalyzed: number;
}

export class UserAnalyzer {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  // Analyze a user's swipe history and generate interest profile
  async analyzeUser(userId: string): Promise<UserInterestProfile> {
    // Fetch user's work interactions
    const { data: interactions, error } = await (await this.supabase)
      .from('work_interactions')
      .select(`
        action,
        works (
          id,
          title,
          abstract,
          openalex_data
        )
      `)
      .eq('user_id', userId)
      .in('action', ['hot', 'bookmark'])
      .order('created_at', { ascending: false })
      .limit(50);

    if (error || !interactions || interactions.length === 0) {
      return this.createEmptyProfile(userId);
    }

    // Transform data for LLM
    const papers = interactions
      .filter(i => i.works && !Array.isArray(i.works))
      .map(i => {
        const work = i.works as any;
        const topics = work.openalex_data?.topics || [];
        const categories = topics.map((t: any) => t.display_name || t.field?.display_name).filter(Boolean);
        return {
          title: work.title as string,
          abstract: work.abstract as string | undefined,
          categories: categories as string[],
          interaction: (i.action === 'hot' ? 'liked' : 'saved') as 'liked' | 'saved',
        };
      });

    if (papers.length === 0) {
      return this.createEmptyProfile(userId);
    }

    try {
      // Use LLM to analyze interests
      const llm = getLLM();
      const profile = await llm.generateUserInterestProfile(papers);

      // Save to database
      const interestProfile: UserInterestProfile = {
        userId,
        interests: profile.interests,
        keywords: profile.keywords,
        preferredCategories: profile.categories,
        researchFocus: profile.researchFocus,
        confidenceScore: profile.confidence,
        lastAnalyzedAt: new Date(),
        totalPapersAnalyzed: papers.length,
      };

      await this.saveProfile(interestProfile);

      return interestProfile;
    } catch (error) {
      console.error('Error analyzing user:', error);
      throw error;
    }
  }

  // Get existing profile or analyze if needed
  async getOrAnalyzeProfile(userId: string, forceRefresh: boolean = false): Promise<UserInterestProfile> {
    if (!forceRefresh) {
      const existing = await this.getProfile(userId);
      if (existing && this.isProfileFresh(existing)) {
        return existing;
      }
    }

    return await this.analyzeUser(userId);
  }

  // Get profile from database
  private async getProfile(userId: string): Promise<UserInterestProfile | null> {
    const { data, error } = await (await this.supabase)
      .from('user_interest_profiles')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      return null;
    }

    return {
      userId: data.user_id,
      interests: data.interests || [],
      keywords: data.keywords || [],
      preferredCategories: data.preferred_categories || [],
      researchFocus: data.research_focus || '',
      confidenceScore: data.confidence_score || 0,
      lastAnalyzedAt: new Date(data.last_analyzed_at),
      totalPapersAnalyzed: data.total_papers_analyzed || 0,
    };
  }

  // Save profile to database
  private async saveProfile(profile: UserInterestProfile): Promise<void> {
    const { error } = await (await this.supabase)
      .from('user_interest_profiles')
      .upsert({
        user_id: profile.userId,
        interests: profile.interests,
        keywords: profile.keywords,
        preferred_categories: profile.preferredCategories,
        research_focus: profile.researchFocus,
        confidence_score: profile.confidenceScore,
        last_analyzed_at: profile.lastAnalyzedAt.toISOString(),
        total_papers_analyzed: profile.totalPapersAnalyzed,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      console.error('Error saving profile:', error);
      throw error;
    }
  }

  // Check if profile is fresh (less than 7 days old)
  private isProfileFresh(profile: UserInterestProfile): boolean {
    const daysSinceUpdate = (Date.now() - profile.lastAnalyzedAt.getTime()) / (1000 * 60 * 60 * 24);
    return daysSinceUpdate < 7 && profile.totalPapersAnalyzed >= 5;
  }

  // Create empty profile for new users
  private createEmptyProfile(userId: string): UserInterestProfile {
    return {
      userId,
      interests: [],
      keywords: [],
      preferredCategories: [],
      researchFocus: 'Not enough interaction data yet.',
      confidenceScore: 0,
      lastAnalyzedAt: new Date(),
      totalPapersAnalyzed: 0,
    };
  }

  // Batch analyze multiple users (for campaigns)
  async batchAnalyzeUsers(userIds: string[]): Promise<Map<string, UserInterestProfile>> {
    const profiles = new Map<string, UserInterestProfile>();

    // Process in batches of 10 to avoid rate limits
    const batchSize = 10;
    for (let i = 0; i < userIds.length; i += batchSize) {
      const batch = userIds.slice(i, i + batchSize);

      const batchProfiles = await Promise.all(
        batch.map(userId =>
          this.getOrAnalyzeProfile(userId).catch(error => {
            console.error(`Error analyzing user ${userId}:`, error);
            return this.createEmptyProfile(userId);
          })
        )
      );

      batchProfiles.forEach(profile => {
        profiles.set(profile.userId, profile);
      });

      // Small delay between batches
      if (i + batchSize < userIds.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return profiles;
  }
}
