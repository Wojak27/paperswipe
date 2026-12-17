import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ProjectsList from '@/components/project-management/ProjectsList';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Collections',
};

export default async function ProjectsPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/');
  }

  // Fetch user's projects with paper counts
  const { data: projects } = await supabase
    .from('projects')
    .select(`
      id,
      name,
      is_default,
      created_at,
      project_works (count)
    `)
    .eq('user_id', user.id)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });

  // Fetch subscription tier
  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_tier')
    .eq('user_id', user.id)
    .single();

  const tier = (profile?.subscription_tier || 'free') as 'free' | 'pro' | 'lifetime';
  const projectsWithCounts = projects?.map(p => ({
    ...p,
    paperCount: p.project_works?.[0]?.count || 0,
  })) || [];

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <ProjectsList initialProjects={projectsWithCounts} tier={tier} />
    </div>
  );
}
