'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

interface EmailPreferences {
  subscribed_to_newsletters: boolean;
  subscribed_to_recommendations: boolean;
  subscribed_to_product_updates: boolean;
  subscribed_to_research_highlights: boolean;
  email_frequency: string;
  unsubscribed_at: string | null;
}

const PREFERENCE_LABELS: Record<string, { label: string; description: string }> = {
  subscribed_to_recommendations: {
    label: 'Weekly Recommendations',
    description: 'Personalized paper recommendations based on your interests',
  },
  subscribed_to_newsletters: {
    label: 'Newsletters',
    description: 'Tips, research highlights, and PaperSwipe news',
  },
  subscribed_to_product_updates: {
    label: 'Product Updates',
    description: 'New features and improvements to PaperSwipe',
  },
  subscribed_to_research_highlights: {
    label: 'Research Highlights',
    description: 'Trending papers and notable research across categories',
  },
};

const FREQUENCY_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'never', label: 'Never' },
];

export default function EmailPreferencesPage() {
  const router = useRouter();
  const [prefs, setPrefs] = useState<EmailPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/email/preferences')
      .then(res => {
        if (!res.ok) throw new Error('Failed to load preferences');
        return res.json();
      })
      .then(data => setPrefs(data))
      .catch(() => setMessage({ type: 'error', text: 'Failed to load email preferences.' }))
      .finally(() => setLoading(false));
  }, []);

  async function updatePreference(updates: Partial<EmailPreferences>) {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/email/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error('Failed to save');
      const data = await res.json();
      setPrefs(data);
      setMessage({ type: 'success', text: 'Preferences saved.' });
    } catch {
      setMessage({ type: 'error', text: 'Failed to save preferences.' });
    } finally {
      setSaving(false);
    }
  }

  async function unsubscribeAll() {
    await updatePreference({
      subscribed_to_newsletters: false,
      subscribed_to_recommendations: false,
      subscribed_to_product_updates: false,
      subscribed_to_research_highlights: false,
    });
  }

  async function resubscribeAll() {
    await updatePreference({
      subscribed_to_newsletters: true,
      subscribed_to_recommendations: true,
      subscribed_to_product_updates: true,
      subscribed_to_research_highlights: true,
    });
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <p className="text-muted-foreground">Loading email preferences...</p>
      </div>
    );
  }

  const allUnsubscribed = prefs && !prefs.subscribed_to_newsletters &&
    !prefs.subscribed_to_recommendations && !prefs.subscribed_to_product_updates &&
    !prefs.subscribed_to_research_highlights;

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <button
        onClick={() => router.push('/console/settings')}
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Settings
      </button>

      <h1 className="text-3xl font-bold mb-2">Email Preferences</h1>
      <p className="text-muted-foreground mb-8">
        Choose which emails you&apos;d like to receive from PaperSwipe.
      </p>

      {message && (
        <div className={`mb-6 p-3 rounded-md text-sm ${
          message.type === 'success'
            ? 'bg-green-500/10 text-green-600 dark:text-green-400'
            : 'bg-red-500/10 text-red-600 dark:text-red-400'
        }`}>
          {message.text}
        </div>
      )}

      {/* Subscription toggles */}
      <div className="mb-8 p-6 bg-card border border-border rounded-lg space-y-6">
        <h2 className="text-xl font-semibold">Email Subscriptions</h2>

        {prefs && Object.entries(PREFERENCE_LABELS).map(([key, { label, description }]) => (
          <div key={key} className="flex items-start justify-between gap-4">
            <div>
              <p className="font-medium">{label}</p>
              <p className="text-sm text-muted-foreground">{description}</p>
            </div>
            <button
              disabled={saving}
              onClick={() => updatePreference({ [key]: !prefs[key as keyof EmailPreferences] })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                prefs[key as keyof EmailPreferences]
                  ? 'bg-green-500'
                  : 'bg-muted-foreground/30'
              } ${saving ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform mt-0.5 ${
                  prefs[key as keyof EmailPreferences] ? 'translate-x-[22px]' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        ))}
      </div>

      {/* Frequency */}
      <div className="mb-8 p-6 bg-card border border-border rounded-lg">
        <h2 className="text-xl font-semibold mb-4">Email Frequency</h2>
        <p className="text-sm text-muted-foreground mb-3">
          How often would you like to receive recommendation emails?
        </p>
        <select
          value={prefs?.email_frequency || 'weekly'}
          disabled={saving}
          onChange={e => updatePreference({ email_frequency: e.target.value })}
          className="w-full max-w-xs px-3 py-2 rounded-md border border-border bg-background text-foreground"
        >
          {FREQUENCY_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      {/* Bulk actions */}
      <div className="p-6 bg-card border border-border rounded-lg">
        <h2 className="text-xl font-semibold mb-4">Bulk Actions</h2>
        <div className="flex gap-3">
          {allUnsubscribed ? (
            <button
              disabled={saving}
              onClick={resubscribeAll}
              className="px-4 py-2 rounded-md bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
            >
              Re-subscribe to all
            </button>
          ) : (
            <button
              disabled={saving}
              onClick={unsubscribeAll}
              className="px-4 py-2 rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
            >
              Unsubscribe from all
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
