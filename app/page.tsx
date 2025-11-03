import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function Home() {
  return (
    <div className="container mx-auto px-4 py-12 max-w-2xl">
      <div className="text-center space-y-8">
        {/* Hero */}
        <div className="space-y-4">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight">
            Swipe through today's arXiv
          </h1>
          <p className="text-xl text-muted-foreground">
            Find the good stuff fast.
          </p>
        </div>

        {/* CTA */}
        <div className="pt-4">
          <Button asChild size="lg" className="text-lg px-8 py-6">
            <Link href="/try">
              Try now
            </Link>
          </Button>
        </div>

        {/* Features */}
        <div className="grid md:grid-cols-3 gap-6 pt-12">
          <div className="space-y-2">
            <div className="text-3xl">🎯</div>
            <h3 className="font-semibold">Browse by Category</h3>
            <p className="text-sm text-muted-foreground">
              Filter by AI, ML, CV, NLP, and more
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-3xl">🌱</div>
            <h3 className="font-semibold">Seed Papers</h3>
            <p className="text-sm text-muted-foreground">
              Get personalized recommendations based on papers you love
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-3xl">💾</div>
            <h3 className="font-semibold">Save & Track</h3>
            <p className="text-sm text-muted-foreground">
              Bookmark papers and build your reading list
            </p>
          </div>
        </div>

        {/* How it works */}
        <div className="pt-12 space-y-4 text-left">
          <h2 className="text-2xl font-bold text-center">How it works</h2>
          <div className="space-y-3">
            <div className="flex gap-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                1
              </div>
              <div>
                <h3 className="font-semibold">Choose your mode</h3>
                <p className="text-sm text-muted-foreground">
                  Browse by category or seed with papers you like
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                2
              </div>
              <div>
                <h3 className="font-semibold">Swipe to decide</h3>
                <p className="text-sm text-muted-foreground">
                  Left to skip (unlimited), Right to hot (10/day), Bookmark to save for later (5/day)
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                3
              </div>
              <div>
                <h3 className="font-semibold">Sign in to keep your saves</h3>
                <p className="text-sm text-muted-foreground">
                  Magic link authentication - no password needed
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
