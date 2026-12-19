"use client";

import { Pencil, Plus } from "lucide-react";
import type { ComponentProps } from "react";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";

export function RecordForm({
  label,
  editing,
  ...props
}: {
  label: string;
  editing: boolean;
} & Pick<ComponentProps<typeof FormDialog>, "action" | "children" | "wide" | "description">) {
  const title = editing ? `Edit ${label}` : `Add ${label}`;
  return (
    <FormDialog
      {...props}
      title={title}
      submitLabel={editing ? "Save changes" : `Create ${label}`}
      trigger={
        <Button>
          {editing ? <Pencil /> : <Plus />}
          {title}
        </Button>
      }
    />
  );
}
