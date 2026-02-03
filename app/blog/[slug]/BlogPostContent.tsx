'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import { blogPosts } from '@/lib/blog-posts';
import type { BlogPost } from '@/lib/blog-posts';

export default function BlogPostContent({ post }: { post: BlogPost }) {
  const currentIndex = blogPosts.findIndex((p) => p.slug === post.slug);
  const prevPost = currentIndex > 0 ? blogPosts[currentIndex - 1] : null;
  const nextPost =
    currentIndex < blogPosts.length - 1 ? blogPosts[currentIndex + 1] : null;

  return (
    <div className="min-h-screen bg-background">
      <article className="max-w-2xl mx-auto px-4 py-8 md:py-16 sm:px-6">
        {/* Back link */}
        <Link
          href="/blog"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Blog
        </Link>

        {/* Header */}
        <header className="mb-10">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground mb-4">
            <span className="flex items-center gap-1">
              <Clock className="w-4 h-4" />
              {post.readTime}
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="w-4 h-4" />
              {new Date(post.publishedAt).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
            {post.title}
          </h1>
          <p className="text-lg text-muted-foreground">{post.subtitle}</p>
          <div className="flex flex-wrap items-center gap-2 mt-4">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="px-2.5 py-1 text-xs rounded-full bg-foreground/[0.07] text-muted-foreground font-medium"
              >
                {tag}
              </span>
            ))}
          </div>
        </header>

        {/* Content */}
        <MarkdownRenderer
          content={post.content}
          className="prose-base sm:prose-lg prose-headings:text-foreground prose-p:text-muted-foreground prose-li:text-muted-foreground prose-strong:text-foreground prose-a:text-foreground prose-a:underline prose-a:underline-offset-2 hover:prose-a:text-foreground/70 prose-blockquote:border-foreground/20 prose-blockquote:text-muted-foreground prose-td:text-muted-foreground prose-th:text-foreground"
        />

        {/* Source */}
        <div className="mt-12 p-4 rounded-lg border border-border bg-muted/30">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Source: </span>
            <a
              href={post.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground underline underline-offset-2 hover:text-foreground/70 inline-flex items-center gap-1"
            >
              Read the original work
              <ExternalLink className="w-3 h-3" />
            </a>
          </p>
        </div>

        {/* Prev / Next navigation */}
        <nav className="mt-12 pt-8 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-4">
          {prevPost ? (
            <Link
              href={`/blog/${prevPost.slug}`}
              className="group flex flex-col p-4 rounded-lg border border-border hover:border-foreground/20 transition-colors"
            >
              <span className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                <ArrowLeft className="w-3 h-3" />
                Previous
              </span>
              <span className="text-sm font-medium text-foreground group-hover:text-foreground/70 transition-colors">
                {prevPost.title}
              </span>
            </Link>
          ) : (
            <div />
          )}
          {nextPost ? (
            <Link
              href={`/blog/${nextPost.slug}`}
              className="group flex flex-col p-4 rounded-lg border border-border hover:border-foreground/20 transition-colors text-right sm:items-end"
            >
              <span className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                Next
                <ArrowRight className="w-3 h-3" />
              </span>
              <span className="text-sm font-medium text-foreground group-hover:text-foreground/70 transition-colors">
                {nextPost.title}
              </span>
            </Link>
          ) : (
            <div />
          )}
        </nav>
      </article>
    </div>
  );
}
