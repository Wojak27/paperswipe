import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdmin } from '@/lib/admin';
import Link from 'next/link';
import { Shield } from 'lucide-react';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/');
  }

  const userIsAdmin = await isAdmin(user.id);

  if (!userIsAdmin) {
    redirect('/');
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Shield className="h-6 w-6 text-primary" />
              <h1 className="text-xl font-bold">Admin Panel</h1>
            </div>
            <nav className="flex items-center gap-6">
              <Link
                href="/admin"
                className="text-sm hover:text-primary transition-colors"
              >
                Dashboard
              </Link>
              <Link
                href="/admin/promo-codes"
                className="text-sm hover:text-primary transition-colors"
              >
                Promo Codes
              </Link>
              <Link
                href="/admin/users"
                className="text-sm hover:text-primary transition-colors"
              >
                Users
              </Link>
              <Link
                href="/admin/cron"
                className="text-sm hover:text-primary transition-colors"
              >
                Cron Jobs
              </Link>
              <Link
                href="/admin/library"
                className="text-sm hover:text-primary transition-colors"
              >
                Library
              </Link>
              <Link
                href="/admin/logs"
                className="text-sm hover:text-primary transition-colors"
                style={{ color: '#ec4899' }} // Highlight just to be fancy
              >
                System Logs
              </Link>
              <Link
                href="/admin/papers"
                className="text-sm hover:text-primary transition-colors"
              >
                Paper Stats
              </Link>
              <Link
                href="/admin/fetch-logs"
                className="text-sm hover:text-primary transition-colors"
              >
                Fetch Logs
              </Link>
              <Link
                href="/admin/default-tags"
                className="text-sm hover:text-primary transition-colors"
              >
                Default Tags
              </Link>
              <Link
                href="/"
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Back to App
              </Link>
            </nav>
          </div>
        </div>
      </div>
      <div className="container mx-auto px-4 py-8">{children}</div>
    </div>
  );
}
