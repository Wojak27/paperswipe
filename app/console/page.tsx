import Link from 'next/link';
import ResearchDesk from './ResearchDesk';
import { chatModels } from '@/lib/ai/chat-models';
import { ArrowRight, Bookmark, FolderOpen, Hourglass, Layers, Settings } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Your reading desk' };

const decks = {
  href: '/console/deck', label: 'Decks', description: 'Browse papers by topic, author or journal.', icon: Layers,
};
const review = {
  href: '/console/saved', label: 'Review', description: 'Revisit papers you picked in the last 24 hours.', icon: Hourglass,
};

function OpenBook() {
  return (
    <svg aria-hidden="true" viewBox="0 0 300 210" className="hidden w-full max-w-[17rem] justify-self-end text-[#176b60] dark:text-teal-300 sm:block">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="181" cy="72" r="36" fill="#f5e9a9" stroke="none" />
        <path d="M181 22V10 M155 29l-6-10 M207 29l6-10 M226 47l10-6 M232 70h12 M135 47l-10-6" />
        <path d="M15 157l21-67q58-13 114 21 56-34 114-21l21 67q-76-10-128 24h-14q-52-34-128-24Z" fill="currentColor" />
        <g fill="hsl(var(--background))">
          <path d="M20 150 39 82q58-13 111 21 53-34 111-21l19 68q-69-8-130 26-61-34-130-26Z" />
          <path d="M27 143 45 74q56-12 105 24 49-36 105-24l18 69q-70-7-123 29-53-36-123-29Z" />
          <path d="M36 135 52 66q56-9 98 29 42-38 98-29l16 69q-66-7-114 34-48-41-114-34Z" />
        </g>
        <path d="M150 95v74 M67 82q34-1 64 21 M64 94q34-1 67 21 M61 106q34 0 48 10 M169 103q30-22 64-21 M169 115q33-22 67-21 M169 127q26-18 50-20" strokeWidth="1.5" />
        <path d="M208 68q8-2 16-2l10 87-10-6-8 9Z" fill="currentColor" />
      </g>
    </svg>
  );
}

export default async function ConsolePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const name = user?.user_metadata?.first_name || user?.user_metadata?.full_name;
  const firstName = typeof name === 'string' ? name.trim().split(/\s+/)[0] : '';
  const greeting = firstName && firstName.length <= 24 && !firstName.includes('@')
    ? `Welcome back, ${firstName}.` : 'Welcome back.';

  const [{ count }, { data: collections }, models] = user ? await Promise.all([
    supabase.from('work_interactions')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('action', 'hot')
        .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()),
    supabase.from('projects').select('id, name').eq('user_id', user.id)
      .order('is_default', { ascending: false }).order('name'),
    chatModels(),
  ]) : [{ count: null }, { data: null }, []];
  const hasReview = count != null && count > 0;
  const items = [
    hasReview ? decks : review,
    { href: '/console/projects', label: 'Collections', description: 'Continue reading, revisit notes or explore a citation timeline.', icon: FolderOpen },
    { href: '/console/saved?tab=bookmarks', label: 'Bookmarks', description: 'Return to papers you saved for later.', icon: Bookmark },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-10 sm:py-9">
      <section className="grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_24%]">
        <div>
          <h1 className="font-serif text-4xl leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-5xl sm:leading-tight">
            {greeting}
          </h1>
          <p className="my-3 max-w-lg text-base leading-relaxed text-muted-foreground">
            {hasReview
              ? count === 1
                ? 'One paper caught your eye. Take a closer look and see if it belongs in a collection.'
                : `You picked out ${count} papers. Start with one that still makes you curious.`
              : 'Have a few minutes? Skim some abstracts and set aside one paper you’d like to read.'}
          </p>
          <Link href={hasReview ? review.href : decks.href}
            className="inline-flex min-h-12 items-center gap-4 rounded-md bg-[#176b60] px-5 font-semibold text-white hover:bg-[#12564d]">
            {hasReview ? 'Open review' : 'Browse decks'}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <OpenBook />
      </section>

      {user && <ResearchDesk collections={collections} models={models} />}

      <nav aria-label="Your research" className="divide-y border-b">
        {items.map(({ href, label, description, icon: Icon }) => (
          <Link key={href} href={href}
            className="group grid grid-cols-[auto_1fr_auto] items-center gap-4 py-5 sm:gap-6 sm:py-6">
            <Icon size={21} strokeWidth={1.6} aria-hidden="true" className="text-[#176b60] dark:text-teal-300" />
            <span className="grid items-baseline gap-1 sm:grid-cols-[8rem_1fr]">
              <span className="font-semibold group-hover:underline">{label}</span>
              <span className="text-sm leading-6 text-muted-foreground">{description}</span>
            </span>
            <ArrowRight size={17} aria-hidden="true" className="text-muted-foreground group-hover:text-foreground" />
          </Link>
        ))}
      </nav>
      <Link href="/console/settings" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground hover:underline">
        <Settings size={16} aria-hidden="true" /> Account settings
      </Link>
    </div>
  );
}
