// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SampleDeck from "@/app/SampleDeck";

afterEach(cleanup);

it("lists only saved samples and resets for another pass", () => {
  render(<SampleDeck />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Save");
  click("Skip");
  click("Skip");
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.getByRole("link").getAttribute("href")).toBe("https://arxiv.org/abs/1706.03762");
  click("Try again");
  expect(screen.getByText("01 / 03")).toBeTruthy();
  click("Skip");
  click("Skip");
  click("Skip");
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});

it("ignores short and cancelled drags and accepts swipes in both directions", () => {
  render(<SampleDeck />);
  const article = screen.getByRole("article");
  article.setPointerCapture = vi.fn();
  const down = () => fireEvent.pointerDown(article, { isPrimary: true, button: 0, clientX: 120 });
  const up = (clientX: number) => fireEvent.pointerUp(article, { isPrimary: true, clientX });
  down();
  up(125);
  down();
  fireEvent.pointerCancel(article);
  up(220);
  expect(screen.getByText("01 / 03")).toBeTruthy();
  down();
  up(210);
  expect(screen.getByText("02 / 03")).toBeTruthy();
  down();
  up(30);
  expect(screen.getByText("03 / 03")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Skip" }));
  expect(screen.getByRole("link").textContent).toContain("Attention Is All You Need");
});
