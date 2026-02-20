'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <button className="p-2 rounded-md text-muted-foreground" aria-label="Toggle theme">
        <Monitor className="h-4 w-4" />
      </button>
    );
  }

  const cycle = () => {
    // Add transition class before switching
    document.documentElement.classList.add('theme-transition');

    if (theme === 'system') setTheme('light');
    else if (theme === 'light') setTheme('dark');
    else setTheme('system');

    // Remove transition class after animation completes
    setTimeout(() => {
      document.documentElement.classList.remove('theme-transition');
    }, 350);
  };

  const icon =
    theme === 'light' ? <Sun className="h-4 w-4" /> :
    theme === 'dark' ? <Moon className="h-4 w-4" /> :
    <Monitor className="h-4 w-4" />;

  const label =
    theme === 'light' ? 'Light mode' :
    theme === 'dark' ? 'Dark mode' :
    'System theme';

  return (
    <button
      onClick={cycle}
      className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
      aria-label={label}
      title={label}
    >
      {icon}
    </button>
  );
}
