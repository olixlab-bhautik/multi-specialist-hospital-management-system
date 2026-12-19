import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ListMeta } from "@/lib/authed-api";

// Keeps the current filters and only swaps the page number.
function pageHref(values: Record<string, string>, page: number): string {
  const params = new URLSearchParams(values);
  params.delete("pageSize");
  params.set("page", String(page));
  return `?${params.toString()}`;
}

export function ListPagination({ meta, values }: { meta: ListMeta; values: Record<string, string> }) {
  const from = (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.page * meta.pageSize, meta.total);
  const hasPrevious = meta.page > 1;
  const hasNext = meta.page < meta.totalPages;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <p>
        {from > to ? "0" : `${from}–${to}`} of {meta.total}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!hasPrevious}
          nativeButton={false}
          render={hasPrevious ? <Link href={pageHref(values, meta.page - 1)} /> : <span />}
        >
          <ChevronLeft />
          Previous
        </Button>
        <span className="text-xs sm:text-sm">
          Page {meta.page} of {Math.max(meta.totalPages, 1)}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={!hasNext}
          nativeButton={false}
          render={hasNext ? <Link href={pageHref(values, meta.page + 1)} /> : <span />}
        >
          Next
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
