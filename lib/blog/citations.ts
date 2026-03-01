// Format web research sources as article citations

import type { WebSource } from './web-research';

export interface WebCitation {
  marker: string; // e.g. "[1]"
  title: string;
  url: string;
}

/**
 * Format web sources into a References section appended to the article.
 * Also ensures any [CITE:...] placeholders are cleaned up.
 */
export function formatWebCitations(
  content: string,
  sources: WebSource[],
): { citations: WebCitation[]; contentWithCitations: string } {
  // Remove any leftover [CITE:...] placeholders
  let updatedContent = content.replace(/\[CITE:[^\]]+\]/g, '');

  // Build citation list from sources
  const citations: WebCitation[] = sources.map((s, i) => ({
    marker: `[${i + 1}]`,
    title: s.title,
    url: s.url,
  }));

  // If the article already has a References section, don't add a duplicate
  if (/^##\s+References/m.test(updatedContent)) {
    return { citations, contentWithCitations: updatedContent };
  }

  // Append References section if we have sources
  if (citations.length > 0) {
    updatedContent += '\n\n---\n\n## References\n\n';
    for (const c of citations) {
      updatedContent += `${c.marker} [${c.title}](${c.url})\n\n`;
    }
  }

  return { citations, contentWithCitations: updatedContent };
}
