'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, MessageCircle } from 'lucide-react';

interface FAQItem {
  question: string;
  answer: string | JSX.Element;
  category: 'getting-started' | 'features' | 'account' | 'billing' | 'technical';
}

const faqs: FAQItem[] = [
  // Getting Started
  {
    category: 'getting-started',
    question: 'What is PaperSwipe?',
    answer: 'PaperSwipe is an AI-powered research paper discovery platform that makes finding relevant academic papers as easy as swiping through social media. We help researchers discover breakthrough papers in their field through personalized recommendations and an intuitive swipe interface.'
  },
  {
    category: 'getting-started',
    question: 'How do I get started?',
    answer: (
      <>
        Getting started is easy:
        <ol className="list-decimal list-inside mt-2 space-y-1">
          <li>Sign up with your email or Google account</li>
          <li>Go to the <Link href="/console/deck" className="text-teal-600 dark:text-teal-400 hover:underline">Deck</Link> to start swiping through papers</li>
          <li>Swipe right (Hot) on papers you like, left (Skip) on others</li>
          <li>Our AI learns your preferences and personalizes your feed</li>
          <li>Check <Link href="/console/saved" className="text-teal-600 dark:text-teal-400 hover:underline">Hot</Link> to review your saved papers</li>
        </ol>
      </>
    )
  },
  {
    category: 'getting-started',
    question: 'Do I need to be a researcher or academic to use PaperSwipe?',
    answer: 'No! PaperSwipe is for anyone interested in staying current with research. Whether you\'re a PhD student, industry professional, or simply curious about the latest science, PaperSwipe helps you discover relevant papers.'
  },

  // Features
  {
    category: 'features',
    question: 'What are Collections and how do I use them?',
    answer: 'Collections are where you can organize papers by topic or research area. Create a collection, add papers to it, and use features like citation graphs, AI chat about your papers, and collaborative note-taking. It\'s like a research folder with superpowers.'
  },
  {
    category: 'features',
    question: 'What is the AI Chatbot and how does it work?',
    answer: 'Our AI chatbot can answer questions about papers in your collections. It reads the PDFs and uses AI to help you understand concepts, compare papers, find connections, and get summaries. Just open a collection and start chatting!'
  },
  {
    category: 'features',
    question: 'What are Citation Graphs?',
    answer: 'Citation graphs visualize how papers in your collection reference each other. You can see which papers are foundational (cited by many), explore reference chains, and discover related work. It\'s a powerful way to understand the research landscape.'
  },
  {
    category: 'features',
    question: 'How does the recommendation system work?',
    answer: 'Our AI learns from your swipes, saves, and collection organization. It considers paper topics, authors, citations, and your interaction patterns to suggest papers you\'ll find valuable. The more you use PaperSwipe, the better your recommendations become.'
  },
  {
    category: 'features',
    question: 'Can I search for specific papers or topics?',
    answer: 'Yes! Use the search feature to find papers by title, author, or keyword. You can also filter by category and date. If you want to explore a specific topic area, you can also create custom searches within your collections.'
  },

  // Account
  {
    category: 'account',
    question: 'How do I change my email preferences?',
    answer: (
      <>
        Go to your <Link href="/console/settings" className="text-teal-600 dark:text-teal-400 hover:underline">Settings</Link> page and navigate to the Email Preferences section. You can control:
        <ul className="list-disc list-inside mt-2 space-y-1">
          <li>Newsletter subscriptions</li>
          <li>Weekly paper recommendations</li>
          <li>Product updates</li>
          <li>Email frequency (daily, weekly, monthly, or never)</li>
        </ul>
      </>
    )
  },
  {
    category: 'account',
    question: 'How do I delete my account?',
    answer: (
      <>
        We\'re sorry to see you go! To delete your account, please post a request on <a href="https://www.reddit.com/r/PaperSwipe/" target="_blank" rel="noopener noreferrer" className="text-teal-600 dark:text-teal-400 hover:underline">r/PaperSwipe</a> or DM us there with your email address. We\'ll process your request within 48 hours. Note that this action is permanent and will delete all your saved papers, collections, and preferences.
      </>
    )
  },
  {
    category: 'account',
    question: 'Is my data secure?',
    answer: 'Yes! We take security seriously. Your data is encrypted, we use industry-standard authentication, and we never share your personal information with third parties without your consent. Read our Privacy Policy for full details.'
  },

  // Billing
  {
    category: 'billing',
    question: 'What are the different subscription tiers?',
    answer: (
      <>
        We offer three tiers:
        <ul className="list-disc list-inside mt-2 space-y-2">
          <li><strong>Free:</strong> 10 papers/day, basic features, 1 collection</li>
          <li><strong>Pro ($9.99/month):</strong> 100 papers/day, unlimited collections, AI chat, citation graphs, priority support</li>
          <li><strong>Lifetime:</strong> One-time payment for all Pro features forever</li>
        </ul>
        Check our <Link href="/pricing" className="text-teal-600 dark:text-teal-400 hover:underline">Pricing</Link> page for current details.
      </>
    )
  },
  {
    category: 'billing',
    question: 'Can I cancel my subscription anytime?',
    answer: 'Yes, you can cancel your Pro subscription anytime from your account settings. You\'ll continue to have access until the end of your current billing period, then your account will automatically downgrade to the Free tier.'
  },
  {
    category: 'billing',
    question: 'Do you offer student discounts?',
    answer: (
      <>
        Yes! We offer special pricing for students. Reach out to us on <a href="https://www.reddit.com/r/PaperSwipe/" target="_blank" rel="noopener noreferrer" className="text-teal-600 dark:text-teal-400 hover:underline">r/PaperSwipe</a> with proof of your student status (e.g., .edu email or student ID) for a discount code.
      </>
    )
  },

  // Technical
  {
    category: 'technical',
    question: 'Which papers are included in PaperSwipe?',
    answer: 'We primarily index papers from arXiv.org, covering computer science, physics, mathematics, biology, and more. We\'re continuously expanding our coverage to include other repositories and journals.'
  },
  {
    category: 'technical',
    question: 'How often is the paper database updated?',
    answer: 'We fetch new papers from arXiv daily. Most new submissions appear in your feed within 24 hours of being published on arXiv.'
  },
  {
    category: 'technical',
    question: 'Can I export my saved papers?',
    answer: 'Yes! From your Collections page, you can export papers in various formats including BibTeX for citations, CSV for spreadsheets, or JSON for custom integrations. This feature is available to Pro users.'
  },
  {
    category: 'technical',
    question: 'The app is slow or not loading. What should I do?',
    answer: (
      <>
        Try these steps:
        <ol className="list-decimal list-inside mt-2 space-y-1">
          <li>Refresh the page (Cmd/Ctrl + R)</li>
          <li>Clear your browser cache and cookies</li>
          <li>Try a different browser or incognito mode</li>
          <li>Check your internet connection</li>
          <li>If issues persist, post about it on <a href="https://www.reddit.com/r/PaperSwipe/" target="_blank" rel="noopener noreferrer" className="text-teal-600 dark:text-teal-400 hover:underline">r/PaperSwipe</a> and we'll help</li>
        </ol>
      </>
    )
  },
  {
    category: 'technical',
    question: 'Do you have a mobile app?',
    answer: 'Not yet, but PaperSwipe works great on mobile browsers! We\'ve optimized the experience for mobile devices, and a native app is on our roadmap for the future.'
  }
];

const categoryNames = {
  'getting-started': 'Getting Started',
  'features': 'Features',
  'account': 'Account & Privacy',
  'billing': 'Billing & Subscriptions',
  'technical': 'Technical'
};

export default function FAQPage() {
  const [openItems, setOpenItems] = useState<Set<number>>(new Set());
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const toggleItem = (index: number) => {
    const newOpenItems = new Set(openItems);
    if (newOpenItems.has(index)) {
      newOpenItems.delete(index);
    } else {
      newOpenItems.add(index);
    }
    setOpenItems(newOpenItems);
  };

  const filteredFaqs = selectedCategory === 'all'
    ? faqs
    : faqs.filter(faq => faq.category === selectedCategory);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="container mx-auto px-4 py-8 md:py-12 max-w-4xl">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-foreground mb-4">
            Frequently Asked Questions
          </h1>
          <p className="text-lg text-muted-foreground mb-8">
            Find answers to common questions about PaperSwipe
          </p>

          {/* Contact Support */}
          <div className="bg-teal-50/50 border border-teal-200 dark:bg-teal-950/30 dark:border-teal-800 rounded-lg p-6 max-w-2xl mx-auto">
            <div className="flex items-start gap-3">
              <MessageCircle className="h-6 w-6 text-teal-600 dark:text-teal-400 flex-shrink-0 mt-0.5" />
              <div className="text-left flex-1">
                <h3 className="font-semibold text-foreground mb-2">
                  Can't find what you're looking for?
                </h3>
                <p className="text-sm text-muted-foreground mb-3">
                  Post your question on our subreddit — we read every post and reply quickly!
                </p>
                <div className="flex flex-wrap gap-3">
                  <a
                    href="https://www.reddit.com/r/PaperSwipe/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Ask on r/PaperSwipe
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Category Filter */}
        <div className="mb-8">
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-2.5 rounded-full text-sm font-medium transition-colors min-h-[44px] ${
                selectedCategory === 'all'
                  ? 'bg-teal-600 text-white'
                  : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
              }`}
            >
              All
            </button>
            {Object.entries(categoryNames).map(([key, name]) => (
              <button
                key={key}
                onClick={() => setSelectedCategory(key)}
                className={`px-4 py-2.5 rounded-full text-sm font-medium transition-colors min-h-[44px] ${
                  selectedCategory === key
                    ? 'bg-teal-600 text-white'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        {/* FAQ Items */}
        <div className="space-y-3">
          {filteredFaqs.map((faq) => {
            const globalIndex = faqs.indexOf(faq);
            const isOpen = openItems.has(globalIndex);

            return (
              <div
                key={globalIndex}
                className="bg-card border border-border rounded-lg overflow-hidden hover:border-muted-foreground/30 transition-colors"
              >
                <button
                  onClick={() => toggleItem(globalIndex)}
                  className="w-full px-4 sm:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-accent transition-colors min-h-[56px]"
                >
                  <div className="flex-1">
                    <span className="text-xs font-medium text-teal-600 dark:text-teal-400 uppercase tracking-wide mb-1 block">
                      {categoryNames[faq.category]}
                    </span>
                    <span className="font-semibold text-foreground">
                      {faq.question}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-5 w-5 text-muted-foreground flex-shrink-0 transition-transform ${
                      isOpen ? 'transform rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 py-4 border-t border-border bg-muted">
                    <div className="text-foreground/80 leading-relaxed">
                      {faq.answer}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom CTA */}
        <div className="mt-12 text-center">
          <div className="bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-950/30 dark:to-emerald-950/30 border border-teal-200 dark:border-teal-800 rounded-lg p-8">
            <h2 className="text-2xl font-bold text-foreground mb-3">
              Ready to discover amazing research?
            </h2>
            <p className="text-muted-foreground mb-6">
              Start swiping through papers and let AI help you find the good stuff.
            </p>
            <Link
              href="/console/deck"
              className="inline-block bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white px-8 py-3 rounded-lg font-semibold transition-all shadow-lg shadow-slate-800/20"
            >
              Start Swiping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
