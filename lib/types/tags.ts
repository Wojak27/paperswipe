/**
 * Tag System Type Definitions
 *
 * This file contains all TypeScript interfaces for the tagging system:
 * - Default tags (system-wide, admin-managed)
 * - User tags (user-owned, including customized defaults and categories)
 * - Paper tags (tags assigned to papers)
 */

export type TagType = 'custom' | 'default' | 'category';

/**
 * Default Tag (System-wide, managed by admins)
 */
export interface DefaultTag {
  id: string;
  name: string;
  color: string;
  description?: string;
  sort_order: number;
  is_active: boolean;
  tag_type: 'label' | 'category';
  created_at: string;
  updated_at: string;
}

/**
 * User Tag (User-owned tag, can be custom, default copy, or category)
 */
export interface UserTag {
  id: string;
  user_id: string;
  name: string;
  color: string;
  tag_type: TagType;
  default_tag_id?: string | null; // Reference to default tag if this is a user's customized copy
  created_at: string;
  updated_at: string;
}

/**
 * Paper Tag (Tag assigned to a paper by a user)
 */
export interface PaperTag {
  user_id: string;
  paper_id: string;
  tag_id: string;
  added_at: string;
  // Joined tag info
  tag?: UserTag;
}

/**
 * Tag with assignment status (for UI)
 */
export interface TagWithStatus extends UserTag {
  is_assigned: boolean; // Whether this tag is currently assigned to the paper
}

/**
 * Tag filter for querying papers
 */
export interface TagFilter {
  include: string[]; // Tag IDs to filter by
  mode: 'any' | 'all'; // Match any tag or all tags
}

/**
 * Tag creation input
 */
export interface CreateTagInput {
  name: string;
  color: string;
  tag_type?: TagType;
}

/**
 * Tag update input
 */
export interface UpdateTagInput {
  name?: string;
  color?: string;
}

/**
 * Paper with tags (extended Paper interface)
 */
export interface PaperWithTags {
  id: string;
  title: string;
  abstract?: string;
  authors: string[];
  categories: string[];
  pdf_url: string;
  code_url?: string;
  published_at?: string;
  saved_at?: string;
  tags?: UserTag[]; // Tags assigned to this paper
}

/**
 * Tag color palette (predefined colors for UI)
 */
export const TAG_COLORS = {
  blue: '#3B82F6',
  green: '#10B981',
  yellow: '#F59E0B',
  red: '#EF4444',
  purple: '#8B5CF6',
  pink: '#EC4899',
  indigo: '#6366F1',
  teal: '#14B8A6',
  orange: '#F97316',
  gray: '#6B7280',
  cyan: '#06B6D4',
  lime: '#84CC16',
} as const;

export type TagColorName = keyof typeof TAG_COLORS;

/**
 * Get color name from hex code
 */
export function getColorName(hex: string): TagColorName {
  const entry = Object.entries(TAG_COLORS).find(([_, color]) => color === hex);
  return (entry?.[0] as TagColorName) || 'gray';
}

/**
 * Get hex code from color name
 */
export function getColorHex(name: TagColorName): string {
  return TAG_COLORS[name];
}

/**
 * Tag statistics
 */
export interface TagStats {
  tag_id: string;
  tag_name: string;
  tag_color: string;
  paper_count: number;
}

/**
 * Default tag creation input (for admins)
 */
export interface CreateDefaultTagInput {
  name: string;
  color: string;
  description?: string;
  sort_order?: number;
  tag_type?: 'label' | 'category';
}

/**
 * Default tag update input (for admins)
 */
export interface UpdateDefaultTagInput {
  name?: string;
  color?: string;
  description?: string;
  sort_order?: number;
  is_active?: boolean;
}
