import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ListPagination } from "@/components/list-pagination";
import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/table-states";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Choice } from "@/features/management/types";
import type { ListMeta } from "@/lib/authed-api";

export function RecordLink({ href, name, code }: { href: string; name: string; code: string }) {
  return (
    <Link href={href} className="group inline-flex max-w-full flex-col gap-1">
      <span className="flex items-center gap-1 font-semibold text-foreground group-hover:text-primary group-hover:underline">
        {name} <ArrowUpRight className="size-3.5 shrink-0 text-primary" />
      </span>
      <span className="font-mono text-xs text-muted-foreground">{code}</span>
    </Link>
  );
}

interface RecordListProps {
  title: string;
  description: string;
  actions?: ReactNode;
  toolbar?: ReactNode;
  placeholder?: string;
  departments?: Choice[];
  columns: string[];
  rows: { id: number; cells: ReactNode[] }[];
  meta: ListMeta;
  values: Record<string, string>;
  resetHref: string;
}

export function RecordList({
  title,
  description,
  actions,
  toolbar,
  placeholder,
  departments,
  columns,
  rows,
  meta,
  values,
  resetHref,
}: RecordListProps) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader title={title} description={description} actions={actions} />
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <div className="p-4">
          {toolbar ?? (
            <ListToolbar
              key={JSON.stringify(values)}
              search={values.search}
              activeFilter={values.active}
              placeholder={placeholder ?? "Search"}
            >
              {departments && (
                <NativeSelect
                  className="max-w-full sm:max-w-52"
                  name="departmentId"
                  aria-label="Department"
                  defaultValue={values.departmentId ?? ""}
                >
                  <option value="">All departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </ListToolbar>
          )}
        </div>
        {rows.length === 0 ? (
          <div className="px-4 pb-4">
            <EmptyState
              title={`No ${title === "Audit log" ? "events" : title.toLowerCase()} found`}
              description="There are no records matching this view."
              action={
                <Link className="text-sm font-medium text-primary hover:underline" href={resetHref}>
                  Reset filters
                </Link>
              }
            />
          </div>
        ) : (
          <Table className="border-t max-md:block">
            <TableHeader className="bg-muted/60 max-md:sr-only">
              <TableRow>
                {columns.map((column) => (
                  <TableHead key={column} className="px-4 text-xs text-muted-foreground">
                    {column}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className="max-md:block">
              {rows.map(({ id, cells }) => (
                <TableRow key={id} className="max-md:flex max-md:flex-col max-md:gap-2 max-md:p-4">
                  {cells.map((cell, i) => (
                    <TableCell
                      key={columns[i]}
                      className="px-4 py-3.5 whitespace-normal wrap-anywhere max-md:flex max-md:justify-between max-md:gap-4 max-md:p-0 max-md:text-right max-md:first:text-left"
                    >
                      {i > 0 && (
                        <span aria-hidden className="shrink-0 text-muted-foreground md:hidden">
                          {columns[i]}
                        </span>
                      )}
                      {cell ?? "—"}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <div className="border-t px-4 py-3">
          <ListPagination meta={meta} values={values} />
        </div>
      </div>
    </div>
  );
}
