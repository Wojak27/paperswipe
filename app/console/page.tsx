'use client';

import Link from 'next/link';
import { Layers, Hourglass, FolderOpen, Settings } from 'lucide-react';

const navItems = [
  { href: '/console/deck', label: 'Decks', description: 'Swipe through research papers', icon: Layers },
  { href: '/console/saved', label: 'Review', description: 'Papers you marked as hot', icon: Hourglass },
  { href: '/console/projects', label: 'Projects', description: 'Organize papers into collections', icon: FolderOpen },
  { href: '/console/settings', label: 'Settings', description: 'Account & preferences', icon: Settings },
];

export default function ConsolePage() {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center p-4">
      <div className="max-w-lg w-full">
        <h1 className="text-2xl font-semibold mb-2 text-center">Welcome back</h1>
        <p className="text-muted-foreground text-center mb-8">What would you like to do?</p>
        <div className="grid grid-cols-2 gap-3">
          {navItems.map(({ href, label, description, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex flex-col items-center gap-2 p-6 rounded-lg border border-border hover:bg-accent transition-colors text-center"
            >
              <Icon className="h-6 w-6 text-muted-foreground" />
              <span className="font-medium text-sm">{label}</span>
              <span className="text-xs text-muted-foreground">{description}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
