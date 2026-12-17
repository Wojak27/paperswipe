import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createSupabaseFake } from "../../helpers/supabase-fake";
import { GET } from "@/app/api/projects/[id]/timeline/route";
import { citationIndex, compareWorks } from "@/lib/projectTimeline";

let db = createSupabaseFake();
vi.mock("@/lib/supabase/server", () => ({ createClientFromRequest: async () => db.client }));
const get = () => GET(new NextRequest("https://example.test/api/projects/p/timeline"), { params: { id: "p" } });
const signedIn = { user: { id: "owner" } };

it("requires login and checks collection ownership before reading citation data", async () => {
  db = createSupabaseFake();
  expect((await get()).status).toBe(401);
  db = createSupabaseFake({}, signedIn);
  expect((await get()).status).toBe(404);
  expect(db.ops).toHaveLength(1);
  expect(db.ops[0].filters).toEqual([["eq", "id", "p"], ["eq", "user_id", "owner"]]);
});

it("combines stored references, outside intermediates and works citing both papers", async () => {
  db = createSupabaseFake({
    projects: () => ({ data: { id: "p" } }),
    project_works: () => ({ data: [
      { work_id: "W1", works: { referenced_works: ["https://openalex.org/W3"] } },
      { work_id: "W2", works: null },
    ] }),
    work_references: () => ({ data: ["W1", "W2"].map(id => ({
      citing_work_id: "W4", referenced_work_id: id, works: { title: "Survey" },
    })) }),
    works: () => ({ data: [{ id: "W3", title: "Intermediate", referenced_works: ["W2", "W99"] }] }),
  }, signedIn);
  const response = await get();
  const { works, partial } = await response.json();
  expect(partial).toBe(false);
  const index = citationIndex([{ id: "W1" }, { id: "W2" }], works);
  expect(compareWorks(index, "W1", "W2")).toMatchObject({ path: ["W1", "W3", "W2"], citers: ["W4"] });
  expect(index.works.has("W99")).toBe(false);
});
