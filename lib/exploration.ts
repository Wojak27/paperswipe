import { createClient } from '@/lib/supabase/server';

/**
 * Thompson Sampling Exploration Strategy
 *
 * Uses Beta distributions to balance exploration vs exploitation for categories.
 * Each category has trials (times shown) and successes (hot/bookmark interactions).
 * We sample from Beta(successes+1, failures+1) and select top-scoring categories.
 */

export interface CategoryExplorationStats {
  category: string;
  trials: number;
  successes: number;
  explorationWeight: number;
}

export interface ExplorationPaper {
  id: string;
  title: string;
  abstract?: string;
  authors: string[];
  categories: string[];
  published_at: string;
  isExploration: boolean;
}

/**
 * Sample from Gamma distribution (using shape-scale parameterization)
 * Used to construct Beta distribution via two Gamma samples
 */
function sampleGamma(shape: number, scale: number = 1): number {
  // Marsaglia and Tsang's method for shape >= 1
  if (shape >= 1) {
    const d = shape - 1/3;
    const c = 1 / Math.sqrt(9 * d);

    while (true) {
      let x: number;
      let v: number;

      do {
        x = randomNormal();
        v = 1 + c * x;
      } while (v <= 0);

      v = v * v * v;
      const u = Math.random();

      if (u < 1 - 0.0331 * x * x * x * x) {
        return d * v * scale;
      }

      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
        return d * v * scale;
      }
    }
  } else {
    // For shape < 1, use Gamma(shape+1) and correction
    return sampleGamma(shape + 1, scale) * Math.pow(Math.random(), 1 / shape);
  }
}

/**
 * Sample from standard normal distribution using Box-Muller transform
 */
function randomNormal(): number {
  const u1 = Math.random();
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Sample from Beta distribution using two Gamma samples
 * Beta(alpha, beta) = Gamma(alpha) / (Gamma(alpha) + Gamma(beta))
 */
function sampleBeta(alpha: number, beta: number): number {
  const x = sampleGamma(alpha);
  const y = sampleGamma(beta);
  return x / (x + y);
}

/**
 * Get exploration statistics for a user's categories
 */
export async function getUserExplorationStats(
  userId: string
): Promise<CategoryExplorationStats[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('category_exploration')
    .select('category, trials, successes, exploration_weight')
    .eq('user_id', userId);

  if (error) {
    console.error('Error fetching exploration stats:', error);
    return [];
  }

  return (data || []).map(row => ({
    category: row.category,
    trials: row.trials,
    successes: row.successes,
    explorationWeight: row.exploration_weight,
  }));
}

/**
 * Thompson sampling: sample from Beta distributions and select top categories
 */
export function selectExplorationCategories(
  stats: CategoryExplorationStats[],
  numCategories: number = 3
): string[] {
  if (stats.length === 0) {
    // New user: return random popular categories
    const popularCategories = [
      'cs.LG', 'cs.AI', 'cs.CV', 'cs.CL', 'cs.CR',
      'stat.ML', 'math.OC', 'cs.RO', 'cs.NE', 'physics.data-an'
    ];
    return popularCategories
      .sort(() => Math.random() - 0.5)
      .slice(0, numCategories);
  }

  // Sample from Beta(successes+1, failures+1) for each category
  const sampledScores = stats.map(stat => {
    const failures = stat.trials - stat.successes;
    const alpha = stat.successes + 1;
    const beta = failures + 1;
    const sampledValue = sampleBeta(alpha, beta);

    return {
      category: stat.category,
      score: sampledValue,
    };
  });

  // Sort by sampled score and take top N
  sampledScores.sort((a, b) => b.score - a.score);
  return sampledScores.slice(0, numCategories).map(s => s.category);
}

/**
 * Get exploration papers for a user
 *
 * @param userId User ID
 * @param limit Max number of papers to return
 * @param excludePaperIds Papers to exclude (already shown/interacted)
 * @param explorationRate Fraction of papers to dedicate to exploration (0-1)
 */
export async function getExplorationPapers(
  userId: string,
  limit: number = 10,
  excludePaperIds: string[] = []
): Promise<ExplorationPaper[]> {
  const supabase = await createClient();

  // Get user's exploration stats
  const stats = await getUserExplorationStats(userId);

  // Get user's known categories (from interactions)
  const { data: userInteractions } = await supabase
    .from('interactions')
    .select('paper_id')
    .eq('user_id', userId)
    .in('action', ['hot', 'bookmark'])
    .limit(50);

  if (!userInteractions || userInteractions.length === 0) {
    // New user: return random recent papers from popular categories
    const popularCategories = ['cs.LG', 'cs.AI', 'cs.CV', 'cs.CL'];

    const { data: papers } = await supabase
      .from('papers')
      .select('id, title, abstract, authors, categories, published_at')
      .overlaps('categories', popularCategories)
      .not('id', 'in', `(${excludePaperIds.join(',')})`)
      .gte('published_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
      .order('published_at', { ascending: false })
      .limit(limit);

    return (papers || []).map(p => ({
      ...p,
      isExploration: true,
    }));
  }

  // Get user's known categories from their saved papers
  const { data: userPapers } = await supabase
    .from('papers')
    .select('categories')
    .in('id', userInteractions.map(i => i.paper_id));

  const knownCategories = new Set<string>();
  (userPapers || []).forEach(p => {
    p.categories.forEach((cat: string) => knownCategories.add(cat));
  });

  // Select exploration categories using Thompson sampling
  const explorationCategories = selectExplorationCategories(stats, 3);

  // Filter to truly exploratory categories (not in user's known set)
  const novelCategories = explorationCategories.filter(
    cat => !knownCategories.has(cat)
  );

  if (novelCategories.length === 0) {
    // User has explored everything - return papers from sampled categories
    const { data: papers } = await supabase
      .from('papers')
      .select('id, title, abstract, authors, categories, published_at')
      .overlaps('categories', explorationCategories)
      .not('id', 'in', `(${[...excludePaperIds, ...userInteractions.map(i => i.paper_id)].join(',')})`)
      .gte('published_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
      .order('published_at', { ascending: false })
      .limit(limit);

    return (papers || []).map(p => ({
      ...p,
      isExploration: true,
    }));
  }

  // Get papers from novel categories
  const { data: explorationPapers } = await supabase
    .from('papers')
    .select('id, title, abstract, authors, categories, published_at')
    .overlaps('categories', novelCategories)
    .not('id', 'in', `(${[...excludePaperIds, ...userInteractions.map(i => i.paper_id)].join(',')})`)
    .gte('published_at', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString())
    .order('published_at', { ascending: false })
    .limit(limit);

  return (explorationPapers || []).map(p => ({
    ...p,
    isExploration: true,
  }));
}

/**
 * Update exploration stats after user interaction
 *
 * @param userId User ID
 * @param paperId Paper ID
 * @param categories Paper's categories
 * @param wasPositive Whether interaction was positive (hot/bookmark)
 */
export async function updateExplorationStats(
  userId: string,
  paperId: string,
  categories: string[],
  wasPositive: boolean
): Promise<void> {
  const supabase = await createClient();

  // Update stats for each category
  for (const category of categories) {
    const { data: existing } = await supabase
      .from('category_exploration')
      .select('trials, successes')
      .eq('user_id', userId)
      .eq('category', category)
      .single();

    if (existing) {
      // Update existing record
      await supabase
        .from('category_exploration')
        .update({
          trials: existing.trials + 1,
          successes: existing.successes + (wasPositive ? 1 : 0),
          last_shown_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .eq('category', category);
    } else {
      // Create new record
      await supabase
        .from('category_exploration')
        .insert({
          user_id: userId,
          category: category,
          trials: 1,
          successes: wasPositive ? 1 : 0,
          last_shown_at: new Date().toISOString(),
          exploration_weight: 0.15, // Default 15% exploration
        });
    }
  }
}

/**
 * Get user's exploration weight (configurable per user)
 */
export async function getUserExplorationWeight(userId: string): Promise<number> {
  const supabase = await createClient();

  const { data } = await supabase
    .from('category_exploration')
    .select('exploration_weight')
    .eq('user_id', userId)
    .limit(1)
    .single();

  return data?.exploration_weight || 0.15; // Default 15%
}

/**
 * Set user's exploration weight
 */
export async function setUserExplorationWeight(
  userId: string,
  weight: number
): Promise<void> {
  const supabase = await createClient();

  // Clamp weight to valid range
  const clampedWeight = Math.max(0, Math.min(1, weight));

  // Update all user's category exploration records
  await supabase
    .from('category_exploration')
    .update({ exploration_weight: clampedWeight })
    .eq('user_id', userId);

  // If no records exist yet, this is a no-op (will be set on first interaction)
}
