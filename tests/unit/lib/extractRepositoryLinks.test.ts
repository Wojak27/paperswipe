import { describe, it, expect } from 'vitest';
import { extractRepositoryLinks, getRepoIcon, getRepoDisplayName } from '@/lib/extractRepositoryLinks';

describe('extractRepositoryLinks', () => {
  it('finds a GitHub repository and labels it owner/repo', () => {
    expect(extractRepositoryLinks('Code: https://github.com/openai/whisper')).toEqual([
      { type: 'github', url: 'https://github.com/openai/whisper', label: 'openai/whisper' },
    ]);
  });

  it('recognises GitLab, Bitbucket and Hugging Face', () => {
    const links = extractRepositoryLinks(
      'See https://gitlab.com/inkscape/inkscape, https://bitbucket.org/team/repo and https://huggingface.co/google/flan-t5-base.',
    );
    expect(links.map((l) => [l.type, l.label])).toEqual([
      ['gitlab', 'inkscape/inkscape'],
      ['bitbucket', 'team/repo'],
      ['huggingface', 'google/flan-t5-base'],
    ]);
  });

  it('strips trailing sentence punctuation and closing brackets', () => {
    const links = extractRepositoryLinks('Our code (https://github.com/a/b). Models at https://github.com/c/d, too.');
    expect(links.map((l) => l.url)).toEqual(['https://github.com/a/b', 'https://github.com/c/d']);
  });

  it('deduplicates the same repository written differently', () => {
    const links = extractRepositoryLinks(
      'https://github.com/a/b and https://GitHub.com/a/b/ and https://github.com/a/b.git and http://www.github.com/a/b#readme',
    );
    expect(links).toHaveLength(1);
  });

  it('does not put ".git" in the label', () => {
    expect(extractRepositoryLinks('https://github.com/a/b.git')[0].label).toBe('a/b');
  });

  it('picks up "code is available at" links on self-hosted Git servers', () => {
    const links = extractRepositoryLinks('The code is available at https://git.example.org/lab/project.');
    expect(links).toEqual([{ type: 'other', url: 'https://git.example.org/lab/project', label: 'Git Repository' }]);
    expect(extractRepositoryLinks('Implementation available at: https://gitlab.inria.fr/team/tool')[0].type).toBe('gitlab');
  });

  it('ignores "available at" links that are not repositories', () => {
    // Regression: any host containing the letters "git" (digitalcommons, digital…)
    // was reported as a Git repository.
    expect(extractRepositoryLinks('The code is available at https://digitalcommons.unl.edu/data/42')).toEqual([]);
    expect(extractRepositoryLinks('Repository available at https://zenodo.org/record/1')).toEqual([]);
  });

  it('does not treat look-alike domains as GitHub', () => {
    expect(extractRepositoryLinks('code available at https://github.com.evil.example/a/b')).toEqual([]);
    expect(extractRepositoryLinks('code available at https://notgithub.com/a/b')).toEqual([]);
  });

  it('returns nothing for text without links or empty input', () => {
    expect(extractRepositoryLinks('No links here.')).toEqual([]);
    expect(extractRepositoryLinks('')).toEqual([]);
    expect(extractRepositoryLinks(undefined as unknown as string)).toEqual([]);
  });
});

describe('repo presentation helpers', () => {
  it('maps every type to an icon and a display name', () => {
    expect(getRepoIcon('github')).toBe('Github');
    expect(getRepoIcon('gitlab')).toBe('GitBranch');
    expect(getRepoIcon('bitbucket')).toBe('GitBranch');
    expect(getRepoIcon('huggingface')).toBe('Bot');
    expect(getRepoIcon('other')).toBe('GitBranch');
    expect(getRepoIcon('nope' as never)).toBe('Link');
    expect(getRepoDisplayName('github')).toBe('GitHub');
    expect(getRepoDisplayName('gitlab')).toBe('GitLab');
    expect(getRepoDisplayName('bitbucket')).toBe('Bitbucket');
    expect(getRepoDisplayName('huggingface')).toBe('HuggingFace');
    expect(getRepoDisplayName('other')).toBe('Repository');
    expect(getRepoDisplayName('nope' as never)).toBe('Code');
  });
});
