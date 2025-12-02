import ModeTabs from "@/components/ModeTabs";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Try PaperSwipe - Start Discovering Research Papers",
  description: "Create your first deck and start swiping through research papers. Get personalized AI recommendations based on your interests.",
  keywords: ["try paperswipe", "start swiping", "research papers", "arxiv discovery", "free trial"],
  openGraph: {
    title: "Try PaperSwipe",
    description: "Create your first deck and start discovering research papers with AI recommendations.",
    url: "https://paperswipe.com/try",
  },
};

export default function TryPage() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold">
            Create Your first Deck and Start Swiping!
          </h1>
          <p className="text-muted-foreground">
            Get personalized recommendations
          </p>
        </div>

        <ModeTabs />
      </div>
    </div>
  );
}
