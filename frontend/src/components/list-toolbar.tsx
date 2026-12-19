import { Search } from "lucide-react";
import Form from "next/form";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

// A GET form: submitting it changes the URL (?search=…&active=…), which re-renders the server page.
// next/form does this as a client-side navigation instead of a full page load.
export function ListToolbar({
  search,
  activeFilter,
  placeholder,
  children,
}: {
  search?: string;
  activeFilter: string;
  placeholder: string;
  children?: ReactNode;
}) {
  return (
    <Form action="" className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-0 basis-full sm:min-w-48 sm:flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="search"
          type="search"
          defaultValue={search}
          placeholder={placeholder}
          aria-label="Search"
          className="pl-8"
        />
      </div>
      {children}
      <NativeSelect name="active" defaultValue={activeFilter} aria-label="Status">
        <NativeSelectOption value="true">Active</NativeSelectOption>
        <NativeSelectOption value="false">Inactive</NativeSelectOption>
        <NativeSelectOption value="all">All</NativeSelectOption>
      </NativeSelect>
      <Button type="submit" variant="secondary">
        Apply
      </Button>
    </Form>
  );
}
