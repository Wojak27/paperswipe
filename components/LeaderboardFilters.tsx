'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { TrendingUp, Flame, Users } from 'lucide-react';
import { useCallback } from 'react';

interface Field {
  id: string;
  display_name: string;
  domain_id?: string;
}

interface LeaderboardFiltersProps {
  view: string;
  period: string;
  field: string | null;
  fields: Field[];
}

const VIEWS = [
  { id: 'papers', label: 'Top Papers', icon: Flame },
  { id: 'rising', label: 'Rising', icon: TrendingUp },
  { id: 'authors', label: 'Top Authors', icon: Users },
];

const PERIODS = [
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'all', label: 'All Time' },
];

// Top fields to show as tabs (rest go in dropdown)
const TOP_FIELDS = [
  'Computer Science',
  'Physics and Astronomy',
  'Biochemistry, Genetics and Molecular Biology',
  'Medicine',
  'Mathematics',
  'Chemistry',
];

export default function LeaderboardFilters({
  view,
  period,
  field,
  fields,
}: LeaderboardFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Build URL with updated params
  const buildUrl = useCallback((updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());

    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === '' || (key === 'view' && value === 'papers') || (key === 'period' && value === 'all')) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });

    const queryString = params.toString();
    return `/leaderboard${queryString ? `?${queryString}` : ''}`;
  }, [searchParams]);

  const handlePeriodChange = (newPeriod: string) => {
    router.push(buildUrl({ period: newPeriod }));
  };

  const handleFieldChange = (newField: string | null) => {
    router.push(buildUrl({ field: newField }));
  };

  const handleViewChange = (newView: string) => {
    router.push(buildUrl({ view: newView }));
  };

  // Separate top fields and others
  const topFields = fields.filter((f) => TOP_FIELDS.includes(f.display_name));
  const otherFields = fields.filter((f) => !TOP_FIELDS.includes(f.display_name));

  return (
    <div className="space-y-4">
      {/* Period Tabs */}
      <div className="flex justify-center">
        <div className="inline-flex bg-muted rounded-lg p-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => handlePeriodChange(p.id)}
              className={`
                px-4 py-2 rounded-md text-sm font-medium transition-all
                ${
                  period === p.id
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }
              `}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2 justify-center">
        <button
          onClick={() => handleFieldChange(null)}
          className={`
            px-3 py-1.5 rounded-full text-sm font-medium transition-all
            ${
              field === null
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }
          `}
        >
          All Fields
        </button>
        {topFields.map((f) => (
          <button
            key={f.id}
            onClick={() => handleFieldChange(f.id)}
            className={`
              px-3 py-1.5 rounded-full text-sm font-medium transition-all
              ${
                field === f.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }
            `}
          >
            {f.display_name.length > 20 ? f.display_name.slice(0, 17) + '...' : f.display_name}
          </button>
        ))}
        {otherFields.length > 0 && (
          <select
            value={field && !topFields.find((f) => f.id === field) ? field : ''}
            onChange={(e) => handleFieldChange(e.target.value || null)}
            className={`
              px-3 py-1.5 rounded-full text-sm font-medium transition-all cursor-pointer
              bg-muted text-muted-foreground hover:bg-muted/80 border-0
              ${
                field && !topFields.find((f) => f.id === field)
                  ? 'bg-primary text-primary-foreground'
                  : ''
              }
            `}
          >
            <option value="">More...</option>
            {otherFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.display_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* View Tabs */}
      <div className="flex flex-wrap gap-2 justify-center pt-2">
        {VIEWS.map((v) => {
          const Icon = v.icon;
          const isActive = view === v.id;
          return (
            <button
              key={v.id}
              onClick={() => handleViewChange(v.id)}
              className={`
                flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all
                ${
                  isActive
                    ? 'bg-gradient-to-r from-teal-600 to-emerald-500 text-white shadow-lg'
                    : 'bg-card border border-border text-muted-foreground hover:bg-muted'
                }
              `}
            >
              <Icon className="w-4 h-4" />
              {v.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
