import {
  blogPosts,
  blogGroups,
  getBlogPost,
  getGroupById,
  getPostsByGroup,
  getAllGroupIds,
} from '@/lib/blog-posts';
import { getBlogPostBySlug } from '@/lib/blog/unified-posts';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import BlogPostContent from './BlogPostContent';
import GroupContent from './GroupContent';

// ISR: revalidate every hour so new DB posts appear quickly
export const revalidate = 3600;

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

  // Check hardcoded posts first, then DB
  const hardcodedPost = getBlogPost(slug);
  const post = hardcodedPost || (await getBlogPostBySlug(slug));
  if (!post) return {};

  // DB posts may have metaTitle/metaDescription (UnifiedBlogPost extends BlogPost)
  const postAny = post as unknown as { metaTitle?: string; metaDescription?: string };
  const metaTitle = postAny.metaTitle || post.title;
  const metaDescription = postAny.metaDescription || post.excerpt;

  return {
    title: `${metaTitle} — PaperSwipe Blog`,
    description: metaDescription,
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
      title: `${metaTitle} | PaperSwipe Blog`,
      description: metaDescription,
      url: `https://paperswipe.co/blog/${post.slug}`,
      type: 'article',
      publishedTime: post.publishedAt,
      ...(post.image ? { images: [{ url: post.image }] } : {}),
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

  // Check hardcoded posts first
  const hardcodedPost = getBlogPost(slug);
  if (hardcodedPost) {
    return <BlogPostContent post={hardcodedPost} />;
  }

  // Fallback to DB posts
  const dbPost = await getBlogPostBySlug(slug);
  if (dbPost) {
    return <BlogPostContent post={dbPost} />;
  }

  notFound();
}
