'use client';

import { Check, Sparkles, Zap, Rocket, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        {/* Header */}
        <div className="text-center mb-16">
          <div className="inline-block px-4 py-2 bg-gradient-to-r from-purple-100 to-pink-100 dark:from-purple-900/30 dark:to-pink-900/30 rounded-full text-purple-700 dark:text-purple-300 text-sm font-semibold mb-4">
            🎉 Alpha Launch Special
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold mb-4 bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent">
            Choose Your Plan
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Get lifetime access during our Alpha phase at a special price
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {/* Free Tier */}
          <div className="bg-card border border-border rounded-2xl p-8 flex flex-col shadow-lg hover:shadow-xl transition-shadow">
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="h-5 w-5 text-blue-500" />
                <h2 className="text-2xl font-bold">Free</h2>
              </div>
              <div className="flex items-baseline gap-1 mb-2">
                <span className="text-4xl font-bold">$0</span>
                <span className="text-muted-foreground">/month</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Perfect for getting started with paper discovery
              </p>
            </div>

            <ul className="space-y-3 mb-8 flex-grow">
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">10 hot saves per day</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">5 bookmarks per day</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">2 projects</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">20 papers per project</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">New & Relevant feed modes</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">Basic paper organization</span>
              </li>
            </ul>

            <Link href="/try" className="w-full">
              <Button variant="outline" className="w-full">
                Get Started
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>

          {/* Alpha Lifetime License */}
          <div className="bg-card border-2 border-primary rounded-2xl p-8 flex flex-col shadow-xl relative">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-gradient-to-r from-purple-600 to-pink-600 text-white px-4 py-1 rounded-full text-sm font-semibold">
              🚀 Alpha Special
            </div>

            <div className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="h-5 w-5 text-primary" />
                <h2 className="text-2xl font-bold">Alpha Lifetime</h2>
              </div>
              <div className="flex items-baseline gap-1 mb-2">
                <span className="text-4xl font-bold">€29</span>
                <span className="text-muted-foreground line-through ml-2 text-xl">€99</span>
              </div>
              <p className="text-sm font-semibold text-primary mb-1">
                One-time payment • Lifetime access
              </p>
              <p className="text-sm text-muted-foreground">
                Special price for early supporters during Alpha
              </p>
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-2 font-medium">
                After Alpha: €19/month subscription
              </p>
            </div>

            <ul className="space-y-3 mb-8 flex-grow">
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm font-semibold">Everything in Free, plus:</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">Unlimited saves and bookmarks</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">Unlimited projects</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">Unlimited papers per project</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">5GB storage for PDFs and previews</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">
                  <strong>Smart Feed:</strong> AI-powered personalized recommendations
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">
                  <strong>Vector Search:</strong> Find similar papers in your collection
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">Priority support</span>
              </li>
            </ul>

            <Link href="/pro" className="w-full">
              <Button className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                Grab Lifetime Access
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>

          {/* Pro Tier */}
          <div className="bg-card border border-border rounded-2xl p-8 flex flex-col shadow-lg hover:shadow-xl transition-shadow relative opacity-90">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-4 py-1 rounded-full text-sm font-semibold">
              Coming Soon
            </div>

            <div className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <Rocket className="h-5 w-5 text-purple-600" />
                <h2 className="text-2xl font-bold">Pro</h2>
              </div>
              <div className="flex items-baseline gap-1 mb-2">
                <span className="text-4xl font-bold">TBA</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Advanced AI features for power users
              </p>
            </div>

            <ul className="space-y-3 mb-8 flex-grow">
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm font-semibold">Everything in Plus, plus:</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">
                  <strong>AI Agent:</strong> Ask questions and get explanations about papers
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">
                  <strong>Advanced Search:</strong> Complex queries across all your papers
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">
                  <strong>Graph View:</strong> Visualize connections between papers
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">10GB+ storage</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">Custom integrations</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
                <span className="text-sm">Premium support</span>
              </li>
            </ul>

            <Button variant="outline" className="w-full" disabled>
              Notify Me
            </Button>
          </div>
        </div>

        {/* FAQ Section */}
        <div className="mt-24 max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">Frequently Asked Questions</h2>
          <div className="space-y-8">
            <div>
              <h3 className="text-lg font-semibold mb-2">What does "Lifetime Access" mean?</h3>
              <p className="text-muted-foreground">
                Pay once, use forever! The Alpha Lifetime License gives you permanent access to all current and future features
                at this special introductory price. No recurring charges, no subscriptions.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold mb-2">Why is the Alpha price so low?</h3>
              <p className="text-muted-foreground">
                We're offering this special price to early supporters who believe in our vision. Your feedback during the Alpha phase
                helps us build a better product. Once we exit Alpha, the price will increase significantly.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold mb-2">What happens if I exceed my daily limits on the free tier?</h3>
              <p className="text-muted-foreground">
                You'll still be able to browse and swipe through papers, but you won't be able to save more until the next day.
                Consider upgrading to the Alpha Lifetime License for unlimited saves and bookmarks.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold mb-2">How does the Smart Feed work?</h3>
              <p className="text-muted-foreground">
                The Smart Feed uses AI to learn from your interactions (saves, bookmarks, swipes) and recommends papers
                that match your research interests. It gets better over time as you use the app more.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold mb-2">When will the Pro tier be available?</h3>
              <p className="text-muted-foreground">
                We're actively working on the advanced AI features for the Pro tier. Alpha Lifetime License holders will get
                special pricing on Pro features when they launch!
              </p>
            </div>
          </div>
        </div>

        {/* CTA Section */}
        <div className="mt-24 text-center">
          <h2 className="text-3xl font-bold mb-4">Ready to supercharge your research?</h2>
          <p className="text-muted-foreground mb-8 max-w-2xl mx-auto">
            Join researchers who are discovering papers faster with PaperSwipe
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/try">
              <Button size="lg" variant="outline">
                Try Free
              </Button>
            </Link>
            <Link href="/pro">
              <Button size="lg" className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                Get Lifetime Access - €29
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
