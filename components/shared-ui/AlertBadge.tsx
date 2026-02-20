'use client';

import { Bell } from 'lucide-react';

interface AlertBadgeProps {
  alertName: string;
  alertType: string;
}

export default function AlertBadge({ alertName, alertType }: AlertBadgeProps) {
  const typeIcons: Record<string, string> = {
    keyword: '🔍',
    author: '👤',
    category: '📁',
    related_papers: '🔗',
  };

  const icon = typeIcons[alertType] || '🔔';

  return (
    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary rounded-full text-sm font-medium">
      <Bell className="w-3.5 h-3.5" />
      <span className="whitespace-nowrap">
        {icon} {alertName}
      </span>
    </div>
  );
}
