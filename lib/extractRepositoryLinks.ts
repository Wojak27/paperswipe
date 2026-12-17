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
export function extractRepositoryLinks(text: string): RepositoryLink[] {
  const links: RepositoryLink[] = [];
  if (!text) return links;
  const seenUrls = new Set<string>();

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

/** True if `hostname` is `domain` or one of its subdomains. */
function isHost(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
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
    const repoName =
      pathParts.length >= 2 ? `${pathParts[0]}/${pathParts[1].replace(/\.git$/i, '')}` : '';

    // Hosts are matched exactly (or as a subdomain). Substring matching would
    // accept look-alikes such as "github.com.evil.example".
    if (isHost(hostname, 'github.com')) {
      return { type: 'github', url, label: repoName || 'GitHub Repository' };
    }
    // Self-hosted GitLab instances conventionally live at gitlab.<org>.
    if (isHost(hostname, 'gitlab.com') || hostname.startsWith('gitlab.')) {
      return { type: 'gitlab', url, label: repoName || 'GitLab Repository' };
    }
    if (isHost(hostname, 'bitbucket.org')) {
      return { type: 'bitbucket', url, label: repoName || 'Bitbucket Repository' };
    }
    if (isHost(hostname, 'huggingface.co')) {
      return { type: 'huggingface', url, label: repoName || 'HuggingFace Model/Dataset' };
    }
    // Other Git hosts: a host label that names a Git server (git.example.org,
    // gitea.example.org), a known forge, or a clone URL ending in ".git".
    // (Checking for the letters "git" anywhere matched "digitalcommons".)
    const isGitHost =
      hostname.split('.').some((label) => /^(git|gitea|gitee|gitlab|gogs|forgejo)\d*$/.test(label)) ||
      isHost(hostname, 'codeberg.org') ||
      isHost(hostname, 'sr.ht');
    if (isGitHost || /\.git$/i.test(urlObj.pathname)) {
      return { type: 'other', url, label: 'Git Repository' };
    }

    return null;
  } catch (error) {
    // Invalid URL
    return null;
  }
}

/**
 * Normalize URL for deduplication: ignores protocol, "www.", a trailing slash
 * or ".git", the query string and the fragment.
 */
function normalizeUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
    const path = urlObj.pathname.replace(/\/+$/, '').replace(/\.git$/i, '');
    return `${host}${path}`.toLowerCase();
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
