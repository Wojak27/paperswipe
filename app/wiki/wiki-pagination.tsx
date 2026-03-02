import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getAdjacentPages } from "./wiki-config";

export function WikiPagination({ slug }: { slug: string }) {
  const { prev, next } = getAdjacentPages(slug);

  return (
    <div className="flex items-stretch justify-between gap-4 mt-12 pt-8 border-t border-border">
      {prev ? (
        <Link
          href={`/wiki/${prev.slug}`}
          className="flex items-center gap-3 flex-1 px-4 py-3 rounded-xl border border-border hover:border-teal-500/40 hover:bg-teal-500/5 transition-all group"
        >
          <ChevronLeft className="w-4 h-4 text-muted-foreground group-hover:text-teal-500 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Previous</p>
            <p className="text-sm font-medium text-foreground truncate">
              {prev.title}
            </p>
          </div>
        </Link>
      ) : (
        <div className="flex-1" />
      )}

      {next ? (
        <Link
          href={`/wiki/${next.slug}`}
          className="flex items-center gap-3 flex-1 px-4 py-3 rounded-xl border border-border hover:border-teal-500/40 hover:bg-teal-500/5 transition-all group text-right justify-end"
        >
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Next</p>
            <p className="text-sm font-medium text-foreground truncate">
              {next.title}
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-teal-500 flex-shrink-0" />
        </Link>
      ) : (
        <div className="flex-1" />
      )}
    </div>
  );
}
