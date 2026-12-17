// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ProjectTimeline from "@/components/project-management/ProjectTimeline";

afterEach(cleanup);

const papers = [
  { id: "W1", title: "First", publication_year: 2011, referenced_works: ["W4"] },
  { id: "W2", title: "Later", publication_year: 2020, referenced_works: ["W3", "W4"] },
];

it("shows outside bridges, shared references and shared citers, with a collection-only toggle", async () => {
  const open = vi.fn();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ works: [
    { id: "W3", title: "Bridge", publication_year: 2015, referenced_works: ["W1"] },
    { id: "W4", title: "Foundation" },
    { id: "W5", title: "Survey", referenced_works: ["W1", "W2"] },
  ] }) }));
  render(<ProjectTimeline projectId="p" papers={papers} onOpen={open} />);
  fireEvent.click(screen.getByText("First"));
  fireEvent.click(screen.getByText("Later"));
  expect(await screen.findByText("1 intermediate paper · 2 links")).toBeTruthy();
  expect(screen.getByText("Shared references (1)")).toBeTruthy();
  expect(screen.getByText("Papers citing both (1)")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Bridge/ }).getAttribute("href")).toBe("https://openalex.org/W3");
  fireEvent.click(screen.getByLabelText("Include outside papers"));
  expect(screen.getByText(/No connection found/)).toBeTruthy();
  fireEvent.click(screen.getByText("Clear"));
  fireEvent.click(screen.getByLabelText("Open First"));
  expect(open).toHaveBeenCalledWith("W1");
});

it("keeps local citations available when the outside lookup fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  render(<ProjectTimeline projectId="p" papers={[papers[0], { ...papers[1], referenced_works: ["W1"] }]} onOpen={vi.fn()} />);
  expect(await screen.findByText(/Outside lookup failed/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Paper A"), { target: { value: "W1" } });
  fireEvent.change(screen.getByLabelText("Paper B"), { target: { value: "W2" } });
  expect(screen.getByText(/Direct citation/)).toBeTruthy();
});
