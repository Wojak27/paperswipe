/**
 * Normalizes arXiv IDs from various input formats to base ID (without version)
 *
 * Accepts:
 * - https://arxiv.org/abs/XXXX.XXXXXvN
 * - https://arxiv.org/pdf/XXXX.XXXXXvN.pdf
 * - XXXX.XXXXX
 * - XXXX.XXXXXvN
 *
 * Returns: XXXX.XXXXX (base ID without version)
 */
export function normalizeArxivId(input: string): string | null {
  if (!input) return null;

  // Clean up whitespace
  input = input.trim();

  // Extract from URL patterns
  const urlPatterns = [
    /arxiv\.org\/abs\/([0-9]{4}\.[0-9]{4,5})(v\d+)?/i,
    /arxiv\.org\/pdf\/([0-9]{4}\.[0-9]{4,5})(v\d+)?\.pdf/i,
  ];

  for (const pattern of urlPatterns) {
    const match = input.match(pattern);
    if (match) {
      return match[1]; // Return base ID without version
    }
  }

  // Direct ID pattern (with or without version)
  const directPattern = /^([0-9]{4}\.[0-9]{4,5})(v\d+)?$/;
  const match = input.match(directPattern);
  if (match) {
    return match[1]; // Return base ID without version
  }

  return null;
}

/**
 * Extracts multiple arXiv IDs from text input
 */
export function extractArxivIds(text: string): string[] {
  const lines = text.split(/[\n,;]/);
  const ids: string[] = [];

  for (const line of lines) {
    const normalized = normalizeArxivId(line);
    if (normalized && !ids.includes(normalized)) {
      ids.push(normalized);
    }
  }

  return ids;
}

/**
 * Builds URLs for arXiv resources
 */
export function buildArxivUrls(id: string, version?: number) {
  const versionSuffix = version ? `v${version}` : '';
  return {
    abs: `https://arxiv.org/abs/${id}${versionSuffix}`,
    pdf: `https://export.arxiv.org/pdf/${id}${versionSuffix}.pdf`,
  };
}
