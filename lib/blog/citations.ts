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

  if (citations.length === 0) {
    return { citations, contentWithCitations: updatedContent };
  }

  // Convert in-text [N] markers to clickable anchor links: [[N]](#ref-N)
  // Only match [N] not already followed by ( — those are already markdown links
  const citationNumbers = new Set(citations.map((_, i) => i + 1));
  updatedContent = updatedContent.replace(/\[(\d+)\](?!\()/g, (match, num) => {
    const n = parseInt(num, 10);
    return citationNumbers.has(n) ? `[[${n}]](#ref-${n})` : match;
  });

  // Append References section with HTML anchor IDs so in-text links jump to them
  updatedContent += '\n\n---\n\n## References\n\n';
  for (const c of citations) {
    const n = c.marker.replace(/[[\]]/g, '');
    updatedContent += `<a id="ref-${n}"></a>${c.marker} [${c.title}](${c.url})\n\n`;
  }

  return { citations, contentWithCitations: updatedContent };
}
