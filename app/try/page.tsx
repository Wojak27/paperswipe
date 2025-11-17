import ModeTabs from "@/components/ModeTabs";

export default function TryPage() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold">
            Choose your Paper Discovery mode
          </h1>
          <p className="text-muted-foreground">
            Browse by category or get personalized recommendations
          </p>
        </div>

        <ModeTabs />
      </div>
    </div>
  );
}
