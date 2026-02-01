'use client';

import { useEffect } from 'react';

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

  return <>{children}</>;
}
