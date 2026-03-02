import type { Metadata } from "next";
import { WikiSidebar } from "./wiki-sidebar";

export const metadata: Metadata = {
  title: {
    template: "%s — PaperSwipe Docs",
    default: "Documentation — PaperSwipe",
  },
  description:
    "Learn how to use PaperSwipe to discover, read, and organise research papers.",
};

export default function WikiLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex bg-background">
      <WikiSidebar />
      <main className="flex-1 min-w-0 min-h-screen">
        <div className="mx-auto max-w-2xl px-6 py-10 md:py-14">{children}</div>
      </main>
    </div>
  );
}
