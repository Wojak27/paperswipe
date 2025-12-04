'use client';

import { ReactNode } from 'react';

interface PaperStatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  badge?: {
    label: string;
    value: string | number;
    color?: 'green' | 'blue' | 'orange' | 'red';
  };
  trend?: {
    direction: 'up' | 'down' | 'stable';
    value: string | number;
  };
  className?: string;
}

const badgeColors = {
  green: 'bg-green-100 text-green-800',
  blue: 'bg-blue-100 text-blue-800',
  orange: 'bg-orange-100 text-orange-800',
  red: 'bg-red-100 text-red-800',
};

export function PaperStatsCard({
  title,
  value,
  subtitle,
  icon,
  badge,
  trend,
  className = '',
}: PaperStatsCardProps) {
  const badgeColor = badge?.color || 'blue';

  return (
    <div
      className={`border border-border rounded-lg p-6 bg-card hover:bg-card/80 transition-colors ${className}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
        </div>
        {icon && <div className="text-muted-foreground ml-2">{icon}</div>}
      </div>

      {/* Value */}
      <div className="mb-4">
        <p className="text-3xl font-bold text-foreground">{value}</p>
        {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
      </div>

      {/* Badge and Trend */}
      <div className="flex items-center gap-2 flex-wrap">
        {badge && (
          <div className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badgeColors[badgeColor]}`}>
            {badge.label}: {badge.value}
          </div>
        )}
        {trend && (
          <div className="text-xs text-muted-foreground">
            {trend.direction === 'up' && '↑'}
            {trend.direction === 'down' && '↓'}
            {trend.direction === 'stable' && '→'} {trend.value}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Variant: Full-width progress card
 */
interface ProgressCardProps {
  title: string;
  value: number; // 0-100
  total: number;
  subtitle?: string;
}

export function ProgressCard({ title, value, total, subtitle }: ProgressCardProps) {
  const percentage = total > 0 ? (value / total) * 100 : 0;

  return (
    <div className="border border-border rounded-lg p-6 bg-card">
      <div className="flex items-start justify-between mb-2">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
        </div>
        <p className="text-lg font-bold text-foreground">{Math.round(percentage)}%</p>
      </div>

      {/* Progress bar */}
      <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className="h-full bg-green-500 transition-all duration-300"
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Details */}
      <p className="text-xs text-muted-foreground mt-3">
        {value.toLocaleString()} of {total.toLocaleString()}
      </p>
    </div>
  );
}
