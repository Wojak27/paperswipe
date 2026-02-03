import Link from 'next/link';
import { Clock, ArrowRight, BookOpen } from 'lucide-react';
import { blogPosts } from '@/lib/blog-posts';

export default function BlogPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        {/* Glow blobs */}
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-violet-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-fuchsia-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-4xl mx-auto px-4 py-16 sm:py-24 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-violet-500/20 bg-violet-500/5 text-sm text-violet-400 font-medium mb-6">
            <BookOpen className="w-4 h-4" />
            5-Part Series
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-4">
            <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              The Researcher&apos;s Toolkit
            </span>
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto">
            Five foundational papers that teach you how to read, write,
            structure, present, and think about research. Master the craft
            behind the science.
          </p>
        </div>
      </section>

      {/* Post Grid */}
      <section className="max-w-4xl mx-auto px-4 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {blogPosts.map((post, index) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className={`group relative flex flex-col rounded-xl border border-border bg-card overflow-hidden transition-all duration-300 hover:shadow-lg hover:shadow-violet-500/5 hover:border-violet-500/30 ${
                index === blogPosts.length - 1 ? 'md:col-span-2 md:max-w-lg md:mx-auto md:w-full' : ''
              }`}
            >
              {/* Gradient accent bar */}
              <div className="h-1 bg-gradient-to-r from-violet-500 to-fuchsia-500" />

              <div className="flex flex-col flex-1 p-6">
                {/* Number badge */}
                <div className="flex items-center gap-3 mb-4">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-violet-500/10 text-violet-400 text-sm font-bold">
                    {index + 1}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="w-3 h-3" />
                    {post.readTime}
                  </span>
                </div>

                {/* Title & subtitle */}
                <h2 className="text-xl font-bold text-foreground mb-1 group-hover:text-violet-400 transition-colors">
                  {post.title}
                </h2>
                <p className="text-sm text-muted-foreground mb-3">
                  {post.subtitle}
                </p>

                {/* Excerpt */}
                <p className="text-sm text-muted-foreground/80 flex-1 mb-4 leading-relaxed">
                  {post.excerpt}
                </p>

                {/* Tags + arrow */}
                <div className="flex items-center justify-between">
                  <div className="flex gap-2">
                    {post.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 text-xs rounded-full bg-violet-500/10 text-violet-400 font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-violet-400 group-hover:translate-x-1 transition-all" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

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
            href="/deck"
            className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 text-white font-semibold shadow-lg shadow-violet-500/25 hover:shadow-xl hover:shadow-violet-500/30 hover:scale-105 transition-all"
          >
            Start Swiping
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
