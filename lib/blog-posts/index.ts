export interface BlogPost {
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  readTime: string;
  publishedAt: string;
  tags: string[];
  excerpt: string;
  sourceUrl: string;
  content: string;
  group: string;
  image?: string;
}

export interface BlogGroup {
  id: string;
  label: string;
  description: string;
}

export const blogGroups: BlogGroup[] = [
  {
    id: 'toolkit',
    label: "The Researcher's Toolkit",
    description:
      'Five foundational papers that teach you how to read, write, structure, present, and think about research.',
  },
  {
    id: 'ai-ml',
    label: 'AI & Machine Learning',
    description:
      'Field-specific guides for writing papers in LLMs, computer vision, NLP, reinforcement learning, and AI agents.',
  },
  {
    id: 'hard-tech',
    label: 'Hard Tech',
    description:
      'Writing guides for robotics, cybersecurity, quantum computing, software engineering, and distributed systems.',
  },
  {
    id: 'quant-sciences',
    label: 'Quantitative Sciences',
    description:
      'How to write papers in astrophysics, high energy physics, condensed matter, and mathematics.',
  },
  {
    id: 'emerging',
    label: 'Emerging Fields',
    description:
      'Guides for bioinformatics, quantitative finance, HCI, signal processing, and data science.',
  },
  {
    id: 'ai-research',
    label: 'AI for Research',
    description:
      'Guides on using AI tools like ChatGPT, Claude, and Perplexity for academic discovery, writing, and analysis.',
  },
];

import { toolkitPosts } from './toolkit';
import { aiMlPosts } from './ai-ml';
import { hardTechPosts } from './hard-tech';
import { quantSciencesPosts } from './quant-sciences';
import { emergingPosts } from './emerging';
import { aiResearchPosts } from './ai-research';

export const blogPosts: BlogPost[] = [
  ...toolkitPosts,
  ...aiMlPosts,
  ...hardTechPosts,
  ...quantSciencesPosts,
  ...emergingPosts,
  ...aiResearchPosts,
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return blogPosts.find((p) => p.slug === slug);
}

export function getAllSlugs(): string[] {
  return blogPosts.map((p) => p.slug);
}

export function getPostsByGroup(groupId: string): BlogPost[] {
  return blogPosts.filter((p) => p.group === groupId);
}

export function getGroupById(groupId: string): BlogGroup | undefined {
  return blogGroups.find((g) => g.id === groupId);
}

export function getAllGroupIds(): string[] {
  return blogGroups.map((g) => g.id);
}
