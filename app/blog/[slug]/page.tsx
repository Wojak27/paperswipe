import { blogPosts, getBlogPost } from '@/lib/blog-posts';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import BlogPostContent from './BlogPostContent';

export function generateStaticParams() {
  return blogPosts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) return {};

  return {
    title: `${post.title} — The Researcher's Toolkit`,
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

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();

  return <BlogPostContent post={post} />;
}
