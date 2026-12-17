'use client';

import { useEffect } from 'react';
import { useAuthStore } from '@/lib/store';

export default function DeckLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Hide footer when this layout is mounted
  useEffect(() => {
    const footer = document.querySelector('footer');
    if (footer) {
      footer.style.display = 'none';
    }

    return () => {
      if (footer) {
        footer.style.display = '';
      }
    };
  }, []);

  // Signed-in desktop users get no top header in decks mode (search moves to the
  // left rail), so pull the deck up into that space. `data-chromeless` lets the
  // server-rendered page size itself to match.
  const { isAuthenticated } = useAuthStore();

  return (
    <div
      data-chromeless={isAuthenticated}
      className={`group/deck ${isAuthenticated ? 'md:-mt-14' : ''}`}
    >
      {children}
    </div>
  );
}
