/**
 * Helpers for Supabase Storage (preview images)
 */

export function getPreviewUrl(paperId: string): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return `${supabaseUrl}/storage/v1/object/public/previews/${paperId}.png`;
}

export function buildPreviewPath(paperId: string): string {
  return `${paperId}.png`;
}
