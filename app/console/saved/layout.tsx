'use client';

import { useEffect } from 'react';

export default function SavedLayout({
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

  return (
    <div className="flex flex-col h-[calc(100vh-var(--header-offset,3.5rem))]">
      {children}
    </div>
  );
}
