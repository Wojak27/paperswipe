import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Sparkles, BookOpen, Target } from "lucide-react";
import ProfilePhoto from "@/components/ProfilePhoto";

export const metadata: Metadata = {
  title: "About Us - Our Story",
  description: "Learn about PaperSwipe and how it helps researchers discover papers faster using AI-powered recommendations. Built by a PhD researcher, for researchers.",
  openGraph: {
    title: "About PaperSwipe - Our Story",
    description: "Built by a PhD researcher to solve the paper discovery problem. Learn how PaperSwipe makes research discovery fast and efficient.",
  },
};

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900">
      <div className="max-w-4xl mx-auto px-4 py-16 sm:px-6 lg:px-8">
        {/* Hero Section */}
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-purple-100 dark:bg-purple-900/30 rounded-full text-purple-700 dark:text-purple-300 text-sm font-medium mb-6">
            <Sparkles className="w-4 h-4" />
            Built by a researcher, for researchers
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 dark:text-gray-100 mb-6">
            Making Research Discovery Fast
          </h1>
          <p className="text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
            Every day, hundreds of research papers are published. PaperSwipe helps you find the ones that matter to you.
          </p>
        </div>

        {/* Story Section */}
        <div className="prose prose-lg dark:prose-invert max-w-none mb-16">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-8 shadow-lg border border-gray-200 dark:border-gray-700 mb-8">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">The Problem</h2>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
              As a PhD researcher in AI and Machine Learning at WASP (Wallenberg AI, Autonomous Systems and Software Program),
              I spend countless hours trying to stay current with the latest research. Every morning, dozens
              of new papers are published in my field. Reading through all the abstracts, trying to determine what's relevant, what's
              groundbreaking, and what I should save for later—it's exhausting.
            </p>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed mt-4">
              I realized every researcher faces the same challenge: how to stay current without drowning in papers.
              We needed a better way.
            </p>
          </div>

          <div className="bg-gradient-to-br from-purple-50 to-blue-50 dark:from-purple-900/20 dark:to-blue-900/20 rounded-2xl p-8 border border-purple-200 dark:border-purple-800 mb-8">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">The Solution</h2>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
              PaperSwipe was born from this frustration. I wanted to apply the same AI technology I research every day
              to solve a problem I face every day. The idea is simple: what if discovering research papers could be as
              easy as swiping through a deck of cards?
            </p>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed mt-4">
              Inspired by the three-pass method for reading papers, PaperSwipe makes that first pass instant.
              Swipe right on what interests you, left on what doesn't. Build your personal collection, organize
              papers into projects, and let AI learn what you care about.
            </p>
          </div>

          {/* Three-Pass Method Connection */}
          <div className="grid md:grid-cols-3 gap-6 mb-12">
            <div className="bg-white dark:bg-slate-800 rounded-xl p-6 shadow border border-gray-200 dark:border-gray-700">
              <div className="w-12 h-12 bg-gradient-to-br from-pink-500 to-red-500 rounded-lg flex items-center justify-center mb-4">
                <span className="text-white text-xl font-bold">1</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">First Pass</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                <strong>Deck:</strong> Swipe through papers in seconds. Get a quick overview and decide what's worth deeper investigation.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-xl p-6 shadow border border-gray-200 dark:border-gray-700">
              <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-blue-500 rounded-lg flex items-center justify-center mb-4">
                <span className="text-white text-xl font-bold">2</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Second Pass</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                <strong>Today's Hot:</strong> Review papers you liked with more attention. Dive into abstracts and PDFs.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-xl p-6 shadow border border-gray-200 dark:border-gray-700">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-500 rounded-lg flex items-center justify-center mb-4">
                <span className="text-white text-xl font-bold">3</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Third Pass</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                <strong>Projects:</strong> Organize papers that deserve deep study. Build your research library.
              </p>
            </div>
          </div>
        </div>

        {/* About Me Section */}
        <div className="bg-gradient-to-br from-white to-purple-50 dark:from-slate-800 dark:to-slate-900 rounded-2xl p-8 shadow-lg border border-gray-200 dark:border-gray-700 mb-12 overflow-hidden relative">
          {/* Decorative background elements */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-purple-200/20 to-blue-200/20 dark:from-purple-500/10 dark:to-blue-500/10 rounded-full blur-3xl -z-0"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-pink-200/20 to-purple-200/20 dark:from-pink-500/10 dark:to-purple-500/10 rounded-full blur-3xl -z-0"></div>

          <div className="relative z-10">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">About the Creator</h2>
            <div className="flex flex-col md:flex-row gap-8 items-start">
              {/* Photo */}
              <ProfilePhoto />

              {/* Text content */}
              <div className="flex-1">
                <h3 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">Karol Wojtulewicz</h3>
                <p className="text-purple-600 dark:text-purple-400 font-semibold mb-1">PhD Researcher @ WASP</p>
                <p className="text-gray-600 dark:text-gray-400 text-sm mb-6">Linköping University, Sweden</p>

                <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-4">
                  I'm a PhD researcher in the Wallenberg AI, Autonomous Systems and Software Program (WASP), based at
                  Linköping University in Sweden. My research focuses on AI and Machine Learning, particularly computer
                  vision and neural networks for real-world applications.
                </p>
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-4">
                  With a background in developing segmentation networks for large-scale data classification, I'm passionate
                  about applying AI to solve practical problems—whether that's in computer vision or helping researchers
                  navigate the ever-growing sea of academic papers.
                </p>

                <div className="flex flex-wrap gap-2 mb-6">
                  <span className="px-3 py-1.5 bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 rounded-full text-sm font-medium shadow-sm">
                    Machine Learning
                  </span>
                  <span className="px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full text-sm font-medium shadow-sm">
                    Computer Vision
                  </span>
                  <span className="px-3 py-1.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 rounded-full text-sm font-medium shadow-sm">
                    AI Research
                  </span>
                </div>

                <div className="flex flex-wrap gap-4">
                  <a
                    href="https://www.linkedin.com/in/karol-wojtulewicz-8a207b11a/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-lg shadow-lg hover:shadow-xl transition-all transform hover:scale-105"
                  >
                    Connect on LinkedIn
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href="https://www.reddit.com/r/PaperSwipe/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-semibold rounded-lg shadow-lg hover:shadow-xl transition-all transform hover:scale-105"
                  >
                    Join r/PaperSwipe
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mission Section */}
        <div className="bg-gradient-to-br from-purple-600 to-blue-600 rounded-2xl p-8 text-white mb-12">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 bg-white/20 rounded-lg flex items-center justify-center flex-shrink-0">
              <Target className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold mb-2">Our Mission</h2>
              <p className="text-purple-100 text-lg leading-relaxed">
                Research should be about discovery and insight, not endless scrolling. We're building tools that help
                researchers spend less time searching and more time thinking.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-white/20 rounded-lg flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold mb-2">What's Next</h2>
              <p className="text-purple-100 text-lg leading-relaxed">
                PaperSwipe is just getting started. We're constantly improving our AI recommendations, adding new features
                for collaboration, and building tools to make research discovery even better. This is a tool built by
                researchers, for researchers—and we're excited to have you along for the journey.
              </p>
            </div>
          </div>
        </div>

        {/* CTA Section */}
        <div className="text-center">
          <h2 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-4">
            Ready to discover papers faster?
          </h2>
          <p className="text-gray-600 dark:text-gray-400 text-lg mb-8">
            Start swiping through today's research and build your personalized paper collection.
          </p>
          <Link
            href="/deck"
            className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transition-all transform hover:scale-105"
          >
            Start Swiping
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </div>
    </main>
  );
}
