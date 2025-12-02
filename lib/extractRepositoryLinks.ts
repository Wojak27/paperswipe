/**
 * Extract repository links from paper text (abstract, comments, etc.)
 */

export interface RepositoryLink {
  type: 'github' | 'gitlab' | 'bitbucket' | 'huggingface' | 'other';
  url: string;
  label: string;
  icon?: string;
}

/**
 * Extract and deduplicate repository links from text
 */
export function extractRepositoryLinks(text: string, codeUrl?: string | null): RepositoryLink[] {
  const links: RepositoryLink[] = [];
  const seenUrls = new Set<string>();

  // Add the primary code_url first if it exists
  if (codeUrl) {
    const link = categorizeRepoLink(codeUrl);
    if (link) {
      links.push(link);
      seenUrls.add(normalizeUrl(codeUrl));
    }
  }

  // Regex patterns for different repository platforms
  const patterns = [
    // GitHub
    /https?:\/\/(?:www\.)?github\.com\/[\w-]+\/[\w.-]+(?:\/[^\s]*)?/gi,
    // GitLab
    /https?:\/\/(?:www\.)?gitlab\.com\/[\w-]+\/[\w.-]+(?:\/[^\s]*)?/gi,
    // Bitbucket
    /https?:\/\/(?:www\.)?bitbucket\.org\/[\w-]+\/[\w.-]+(?:\/[^\s]*)?/gi,
    // HuggingFace
    /https?:\/\/(?:www\.)?huggingface\.co\/[\w-]+\/[\w.-]+(?:\/[^\s]*)?/gi,
    // Generic git repository patterns (match common patterns in abstracts)
    /(?:code|implementation|repository|repo)(?:\s+is)?\s+available\s+at:?\s+(https?:\/\/[^\s]+)/gi,
  ];

  // Extract all matching URLs
  for (const pattern of patterns) {
    const matches = text.matchAll(pattern);
    for (const match of matches) {
      let url = match[1] || match[0]; // Use capture group if available, otherwise full match

      // Clean up URL (remove trailing punctuation)
      url = url.replace(/[.,;:)\]}>]+$/, '');

      const normalizedUrl = normalizeUrl(url);

      // Skip if we've already seen this URL
      if (seenUrls.has(normalizedUrl)) {
        continue;
      }

      const link = categorizeRepoLink(url);
      if (link) {
        links.push(link);
        seenUrls.add(normalizedUrl);
      }
    }
  }

  return links;
}

/**
 * Categorize a repository link by platform
 */
function categorizeRepoLink(url: string): RepositoryLink | null {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase().replace(/^www\./, '');

    // Extract owner/repo from path
    const pathParts = urlObj.pathname.split('/').filter(Boolean);
    const repoName = pathParts.length >= 2 ? `${pathParts[0]}/${pathParts[1]}` : '';

    if (hostname.includes('github.com')) {
      return {
        type: 'github',
        url: url,
        label: repoName || 'GitHub Repository',
      };
    } else if (hostname.includes('gitlab.com')) {
      return {
        type: 'gitlab',
        url: url,
        label: repoName || 'GitLab Repository',
      };
    } else if (hostname.includes('bitbucket.org')) {
      return {
        type: 'bitbucket',
        url: url,
        label: repoName || 'Bitbucket Repository',
      };
    } else if (hostname.includes('huggingface.co')) {
      return {
        type: 'huggingface',
        url: url,
        label: repoName || 'HuggingFace Model/Dataset',
      };
    } else if (hostname.includes('git') || urlObj.pathname.includes('.git')) {
      return {
        type: 'other',
        url: url,
        label: 'Git Repository',
      };
    }

    return null;
  } catch (error) {
    // Invalid URL
    return null;
  }
}

/**
 * Normalize URL for deduplication (remove trailing slashes, fragments, etc.)
 */
function normalizeUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    // Remove trailing slash, hash, and query params for comparison
    return `${urlObj.protocol}//${urlObj.hostname}${urlObj.pathname}`.replace(/\/$/, '').toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

/**
 * Get icon name for repository type (for use with lucide-react)
 */
export function getRepoIcon(type: RepositoryLink['type']): string {
  switch (type) {
    case 'github':
      return 'Github';
    case 'gitlab':
      return 'GitBranch'; // lucide doesn't have GitLab, use generic git icon
    case 'bitbucket':
      return 'GitBranch';
    case 'huggingface':
      return 'Bot'; // Use bot icon for ML models
    case 'other':
      return 'GitBranch';
    default:
      return 'Link';
  }
}

/**
 * Get display name for repository type
 */
export function getRepoDisplayName(type: RepositoryLink['type']): string {
  switch (type) {
    case 'github':
      return 'GitHub';
    case 'gitlab':
      return 'GitLab';
    case 'bitbucket':
      return 'Bitbucket';
    case 'huggingface':
      return 'HuggingFace';
    case 'other':
      return 'Repository';
    default:
      return 'Code';
  }
}
