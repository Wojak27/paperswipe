'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import MarkdownRenderer from '@/components/markdown-editor/MarkdownRenderer';
import { getPostsByGroup, getGroupById } from '@/lib/blog-posts';
import type { BlogPost } from '@/lib/blog-posts';

export default function BlogPostContent({ post }: { post: BlogPost }) {
  const group = getGroupById(post.group);
  const groupPosts = getPostsByGroup(post.group);
  const currentIndex = groupPosts.findIndex((p) => p.slug === post.slug);
  const prevPost = currentIndex > 0 ? groupPosts[currentIndex - 1] : null;
  const nextPost =
    currentIndex < groupPosts.length - 1 ? groupPosts[currentIndex + 1] : null;

  return (
    <div className="min-h-screen bg-background">
      <article className="max-w-2xl mx-auto px-4 py-8 md:py-16 sm:px-6">
        {/* Back link */}
        <Link
          href={group ? `/blog/${post.group}` : '/blog'}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          {group ? 'Back to Series' : 'Back to Blog'}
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
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground mb-3">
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

        {/* Hero image */}
        <div className="mb-10 rounded-xl overflow-hidden border border-border bg-muted/30 aspect-[2/1]">
          {post.image ? (
            <img
              src={post.image}
              alt={post.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground/30">
              <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0 0 22.5 18.75V5.25A2.25 2.25 0 0 0 20.25 3H3.75A2.25 2.25 0 0 0 1.5 5.25v13.5A2.25 2.25 0 0 0 3.75 21Z" />
              </svg>
            </div>
          )}
        </div>

        {/* Content (strip leading # title to avoid duplicate heading) */}
        <MarkdownRenderer
          content={post.content.replace(/^#\s+.+\n+/, '')}
          className="prose-base sm:prose-lg prose-headings:text-foreground prose-p:text-muted-foreground prose-li:text-muted-foreground prose-strong:text-foreground prose-a:text-foreground prose-a:underline prose-a:underline-offset-2 hover:prose-a:text-foreground/70 prose-blockquote:border-foreground/20 prose-blockquote:text-muted-foreground prose-td:text-muted-foreground prose-th:text-foreground"
        />

        {/* Source (only for posts with a real source URL) */}
        {post.sourceUrl && (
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
        )}

        {/* PaperSwipe CTA */}
        <div className="mt-12 p-6 rounded-xl border border-border bg-muted/30 text-center">
          <h3 className="text-lg font-bold text-foreground mb-2">
            Ready to put this into practice?
          </h3>
          <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">
            Discover the latest research in your field. Swipe through papers,
            build your reading list, and stay ahead of the curve.
          </p>
          <Link
            href="/console/deck"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-foreground text-background font-semibold shadow-lg hover:opacity-90 hover:scale-105 transition-all text-sm"
          >
            Start Swiping
            <ArrowRight className="w-4 h-4" />
          </Link>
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
