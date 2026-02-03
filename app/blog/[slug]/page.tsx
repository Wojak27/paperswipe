import {
  blogPosts,
  blogGroups,
  getBlogPost,
  getGroupById,
  getPostsByGroup,
  getAllGroupIds,
} from '@/lib/blog-posts';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import BlogPostContent from './BlogPostContent';
import GroupContent from './GroupContent';

export function generateStaticParams() {
  const postParams = blogPosts.map((post) => ({ slug: post.slug }));
  const groupParams = blogGroups.map((group) => ({ slug: group.id }));
  return [...groupParams, ...postParams];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  // Check if it's a group page
  const group = getGroupById(slug);
  if (group) {
    return {
      title: `${group.label} — PaperSwipe Blog`,
      description: group.description,
      alternates: {
        canonical: `/blog/${group.id}`,
      },
      openGraph: {
        title: `${group.label} | PaperSwipe Blog`,
        description: group.description,
        url: `https://paperswipe.co/blog/${group.id}`,
        type: 'website',
      },
    };
  }

  // Otherwise it's a post
  const post = getBlogPost(slug);
  if (!post) return {};

  return {
    title: `${post.title} — PaperSwipe Blog`,
    description: post.excerpt,
    keywords: [
      ...post.tags,
      'research skills',
      'academic guide',
      post.author,
    ],
    alternates: {
      canonical: `/blog/${post.slug}`,
    },
    openGraph: {
      title: `${post.title} | PaperSwipe Blog`,
      description: post.excerpt,
      url: `https://paperswipe.co/blog/${post.slug}`,
      type: 'article',
      publishedTime: post.publishedAt,
    },
  };
}

export default async function BlogSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Check if it's a group page
  const group = getGroupById(slug);
  if (group) {
    const posts = getPostsByGroup(group.id);
    return <GroupContent group={group} posts={posts} />;
  }

  // Otherwise it's a post
  const post = getBlogPost(slug);
  if (!post) notFound();

  return <BlogPostContent post={post} />;
}
