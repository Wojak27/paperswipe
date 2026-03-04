import { redirect } from 'next/navigation';

export default function LeaderboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  redirect('/');
  return children;
}
