import { expect, it } from "vitest";
import { chronological, citationIndex, compareWorks, references } from "@/lib/projectTimeline";

const work = (id: string, ...refs: string[]) => ({ id, referenced_works: refs });

it("normalizes OpenAlex links, handles legacy reference records and ignores duplicates and self references", () => {
  const idx = citationIndex([work("W1", "W1", "https://openalex.org/W2", "W2"), work("W2")]);
  expect([...idx.outgoing.get("W1")!]).toEqual(["W2"]);
  expect(references([null, "{bad", { id: "W2" }, '{"id":"W3","title":"Paper"}']).map(w => w.id)).toEqual(["W2", "W3"]);
  expect(compareWorks(idx, "W2", "W1").path).toEqual(["W1", "W2"]);
});

it("finds the shortest directed chain through outside papers despite a shorter shared link and a cycle", () => {
  const idx = citationIndex([work("A", "B", "X", "R"), work("D", "R"), work("E", "A", "D")],
    [work("B", "C", "A"), work("C", "D"), work("X", "Y"), work("Y", "B"), work("Z", "D", "A")]);
  expect(compareWorks(idx, "D", "A")).toEqual({
    path: ["A", "B", "C", "D"], directed: true, references: ["R"], citers: ["E", "Z"],
  });
});

it("distinguishes a mixed path from a directed chain or a disconnected paper", () => {
  const idx = citationIndex([work("A", "R"), work("B", "R"), work("C")]);
  expect(compareWorks(idx, "A", "B")).toMatchObject({ directed: false, path: ["A", "R", "B"] });
  expect(compareWorks(idx, "A", "C").path).toEqual([]);
});

it("sorts dates within years and retains undated works", () => {
  expect(chronological([work("U"), { id: "B", publication_date: "2020-03-01" },
    { id: "A", publication_date: "2020-01-01" }, { id: "C", publication_year: 1999 }])
    .map(w => w.id)).toEqual(["C", "A", "B", "U"]);
});
