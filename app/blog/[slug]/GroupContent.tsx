import Link from 'next/link';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import type { BlogGroup, BlogPost } from '@/lib/blog-posts';

export default function GroupContent({
  group,
  posts,
}: {
  group: BlogGroup;
  posts: BlogPost[];
}) {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-foreground/[0.03] rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-foreground/[0.03] rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-4xl mx-auto px-4 py-16 sm:py-24">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
          >
            <ArrowLeft className="w-4 h-4" />
            All Series
          </Link>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-4 text-foreground">
            {group.label}
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl">
            {group.description}
          </p>
        </div>
      </section>

      {/* Posts Grid */}
      <div className="max-w-4xl mx-auto px-4 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {posts.map((post, index) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className={`group relative flex flex-col rounded-xl border border-border bg-card overflow-hidden transition-all duration-300 hover:shadow-lg hover:shadow-foreground/5 hover:border-foreground/20 ${
                posts.length % 2 !== 0 && index === posts.length - 1
                  ? 'md:col-span-2 md:max-w-lg md:mx-auto md:w-full'
                  : ''
              }`}
            >
              <div className="h-0.5 bg-gradient-to-r from-foreground/20 to-foreground/5" />

              <div className="flex flex-col flex-1 p-5">
                <div className="flex items-center gap-3 mb-3">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-foreground/[0.07] text-foreground/70 text-xs font-bold">
                    {index + 1}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="w-3 h-3" />
                    {post.readTime}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-foreground mb-1 group-hover:text-foreground/80 transition-colors leading-snug">
                  {post.title}
                </h3>
                <p className="text-xs text-muted-foreground mb-2">
                  {post.subtitle}
                </p>

                <p className="text-sm text-muted-foreground/80 flex-1 mb-3 leading-relaxed line-clamp-2">
                  {post.excerpt}
                </p>

                <div className="flex items-center justify-between">
                  <div className="flex gap-1.5">
                    {post.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 text-xs rounded-full bg-foreground/[0.07] text-muted-foreground font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-1 transition-all" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* CTA */}
      <section className="border-t border-border bg-muted/30">
        <div className="max-w-4xl mx-auto px-4 py-12 text-center">
          <h2 className="text-2xl font-bold mb-3">
            Ready to discover papers?
          </h2>
          <p className="text-muted-foreground mb-6 max-w-md mx-auto">
            Put these skills into practice. Swipe through the latest research
            and build your reading list.
          </p>
          <Link
            href="/console/deck"
            className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-foreground text-background font-semibold shadow-lg hover:opacity-90 hover:scale-105 transition-all"
          >
            Start Swiping
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
