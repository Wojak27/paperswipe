import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdmin } from '@/lib/admin';
import Link from 'next/link';
import { Shield, Mail, ArrowLeft } from 'lucide-react';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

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
    <div className="min-h-screen bg-background" style={{ paddingTop: 0 }}>
      <div className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Link href="/admin" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
              <Shield className="h-6 w-6 text-primary" />
              <h1 className="text-xl font-bold">Admin Panel</h1>
            </Link>
            <nav className="flex items-center gap-6">
              <Link
                href="/admin"
                className="text-sm hover:text-primary transition-colors"
              >
                Dashboard
              </Link>
              <Link
                href="/admin/email"
                className="text-sm hover:text-primary transition-colors"
              >
                Email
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
                style={{ color: '#ec4899' }}
              >
                System Logs
              </Link>
              <Link
                href="/admin/fetch-logs"
                className="text-sm hover:text-primary transition-colors"
              >
                Fetch Logs
              </Link>
              <Link
                href="/admin/blog"
                className="text-sm hover:text-primary transition-colors"
              >
                Blog
              </Link>
              <Link
                href="/admin/support"
                className="text-sm hover:text-primary transition-colors"
              >
                Support
              </Link>
              <Link
                href="/"
                className="text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              >
                <ArrowLeft className="h-3 w-3" />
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
