import { NextRequest, NextResponse } from "next/server";
import { createClientFromRequest } from "@/lib/supabase/server";
import { references, workKey, type TimelineWork } from "@/lib/projectTimeline";

// Only return public bibliographic fields. Never expose other users' collection membership.
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const db = await createClientFromRequest(request);
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: project } = await db.from("projects").select("id")
    .eq("id", params.id).eq("user_id", user.id).single();
  if (!project) return NextResponse.json({ error: "Collection not found" }, { status: 404 });

  const { data, error } = await db.from("project_works")
    .select("work_id,works(openalex_data->referenced_works)").eq("project_id", params.id);
  if (error || !data) return NextResponse.json({ error: "Cannot load references" }, { status: 500 });

  const members = new Set<string>();
  const targets = new Map<string, number>();
  const extra = new Map<string, TimelineWork>();
  for (const row of data) {
    members.add(workKey(row.work_id));
    const work = Array.isArray(row.works) ? row.works[0] : row.works;
    const refs = references(work?.referenced_works);
    extra.set(workKey(row.work_id), { id: row.work_id, referenced_works: refs });
    for (const { id } of refs) {
      targets.set(id, (targets.get(id) ?? 0) + 1);
    }
  }
  // Look up incoming citations as well as the outgoing references in the collection.
  let partial = data.length >= 1000;
  const ids = [...members];
  for (let i = 0; i < ids.length; i += 60) {
    const result = await db.from("work_references")
      .select("citing_work_id,referenced_work_id,works(title,publication_date,publication_year)")
      .in("referenced_work_id", ids.slice(i, i + 60)).limit(1000);
    if (result.error || result.data?.length === 1000) partial = true;
    for (const row of result.data ?? []) {
      const id = workKey(row.citing_work_id);
      const work = Array.isArray(row.works) ? row.works[0] : row.works;
      const previous = extra.get(id)?.referenced_works;
      extra.set(id, { ...work, id, referenced_works: [...(Array.isArray(previous) ? previous : []), row.referenced_work_id] });
    }
  }

  // Expand one layer of cached outside works, prioritising shared references.
  const outside = [...targets.keys()].filter(id => !members.has(id) && /^W\d+$/.test(id))
    .sort((a, b) => targets.get(b)! - targets.get(a)!);
  if (outside.length > 600) partial = true;
  const known = new Set([...members, ...outside, ...extra.keys()]);
  for (let i = 0; i < Math.min(600, outside.length); i += 60) {
    const result = await db.from("works").select("id,title,publication_date,publication_year,openalex_data->referenced_works")
      .in("id", outside.slice(i, i + 60));
    if (result.error) partial = true;
    for (const row of result.data ?? []) {
      const previous = extra.get(row.id)?.referenced_works;
      const refs = references(row.referenced_works).map(r => r.id).filter(id => known.has(id));
      extra.set(row.id, { ...row, referenced_works: [...(Array.isArray(previous) ? previous : []), ...refs] });
    }
  }
  return NextResponse.json({ works: [...extra.values()], partial }, { headers: { "Cache-Control": "private, no-store" } });
}
