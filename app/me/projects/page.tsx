import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { Folder } from 'lucide-react';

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
      project_papers (count)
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

  const tier = profile?.subscription_tier || 'free';
  const projectsWithCounts = projects?.map(p => ({
    ...p,
    paperCount: p.project_papers?.[0]?.count || 0,
  })) || [];

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">My Projects</h1>
        <p className="text-muted-foreground">
          Organize your saved papers into projects.
          {tier === 'free' && ' Free tier: 2 custom projects + default Bookmarks.'}
          {tier === 'pro' && ' Pro tier: Unlimited projects!'}
        </p>
      </div>

      {/* Project limit info */}
      {tier === 'free' && (
        <div className="mb-6 p-4 bg-secondary rounded-lg border border-border">
          <p className="text-sm">
            <strong>Projects: {projectsWithCounts.filter(p => !p.is_default).length}/2 custom projects used</strong>
            <br />
            <Link href="/pro" className="text-primary hover:underline">
              Upgrade to Pro
            </Link> for unlimited projects.
          </p>
        </div>
      )}

      {/* Projects list */}
      <div className="space-y-4">
        {projectsWithCounts.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p>No projects yet. Start saving papers to create your first project!</p>
          </div>
        ) : (
          projectsWithCounts.map((project) => (
            <Link
              key={project.id}
              href={`/me/projects/${project.id}`}
              className="block p-6 bg-card border border-border rounded-lg hover:border-primary transition-colors"
            >
              <div className="flex items-start gap-4">
                <Folder className="w-6 h-6 text-primary flex-shrink-0 mt-1" />
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-semibold mb-1">
                    {project.name}
                    {project.is_default && (
                      <span className="ml-2 text-xs text-muted-foreground font-normal">
                        (Default)
                      </span>
                    )}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {project.paperCount} {project.paperCount === 1 ? 'paper' : 'papers'}
                  </p>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
