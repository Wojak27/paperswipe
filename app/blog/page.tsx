import Link from 'next/link';
import { ArrowRight, BookOpen } from 'lucide-react';
import { blogGroups, getPostsByGroup } from '@/lib/blog-posts';
import { getPublishedDBPosts } from '@/lib/blog/unified-posts';

export const revalidate = 3600;

export default async function BlogPage() {
  const latestPosts = await getPublishedDBPosts();

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-foreground/[0.03] rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-foreground/[0.03] rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-4xl mx-auto px-4 py-16 sm:py-24 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-border bg-muted/50 text-sm text-muted-foreground font-medium mb-6">
            <BookOpen className="w-4 h-4" />
            25+ Guides &amp; Articles
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-4 text-foreground">
            The PaperSwipe Blog
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto">
            From foundational skills to field-specific writing guides — everything
            you need to publish research that gets read.
          </p>
        </div>
      </section>

      {/* Group Cards */}
      <div className="max-w-4xl mx-auto px-4 py-12 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {blogGroups.map((group) => {
            const posts = getPostsByGroup(group.id);
            if (posts.length === 0) return null;

            return (
              <Link
                key={group.id}
                href={`/blog/${group.id}`}
                className="group relative flex flex-col rounded-xl border border-border bg-card overflow-hidden transition-all duration-300 hover:shadow-lg hover:shadow-foreground/5 hover:border-foreground/20"
              >
                <div className="h-0.5 bg-gradient-to-r from-foreground/20 to-foreground/5" />

                <div className="flex flex-col flex-1 p-6">
                  <div className="flex items-center gap-2 mb-2">
                    <h2 className="text-xl font-bold text-foreground group-hover:text-foreground/80 transition-colors">
                      {group.label}
                    </h2>
                    {group.id === 'toolkit' && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full bg-foreground text-background">
                        Start here
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mb-4 flex-1">
                    {group.description}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground font-medium">
                      {posts.length} {posts.length === 1 ? 'guide' : 'guides'}
                    </span>
                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-1 transition-all" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Latest Articles from DB */}
      {latestPosts.length > 0 && (
        <section className="border-t border-border">
          <div className="max-w-4xl mx-auto px-4 py-12 sm:py-16">
            <h2 className="text-2xl font-bold mb-6">Latest Articles</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {latestPosts.slice(0, 6).map((post) => (
                <Link
                  key={post.slug}
                  href={`/blog/${post.slug}`}
                  className="group flex flex-col rounded-xl border border-border bg-card overflow-hidden transition-all duration-300 hover:shadow-lg hover:shadow-foreground/5 hover:border-foreground/20"
                >
                  {post.image && (
                    <div className="aspect-[16/9] overflow-hidden">
                      <img
                        src={post.image}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  )}
                  <div className="flex flex-col flex-1 p-4">
                    <h3 className="font-semibold text-sm mb-1 group-hover:text-foreground/80 transition-colors line-clamp-2">
                      {post.title}
                    </h3>
                    <p className="text-xs text-muted-foreground mb-3 line-clamp-2 flex-1">
                      {post.excerpt}
                    </p>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{post.readTime}</span>
                      <span>{new Date(post.publishedAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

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
