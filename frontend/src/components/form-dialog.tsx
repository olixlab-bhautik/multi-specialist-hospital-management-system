"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import {
  startTransition,
  useActionState,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { useRouter } from "next/navigation";
import { useFeedback } from "./feedback";
import type { FormState } from "@/lib/form-state";

type FormAction = (previous: FormState, formData: FormData) => Promise<FormState>;

interface FormDialogProps {
  trigger: ReactElement;
  title: string;
  description?: string;
  submitLabel: string;
  action: FormAction;
  // Render prop: the fields get the latest state so they can show their own errors.
  children: (state: FormState) => ReactNode;
  wide?: boolean;
}

export function FormDialog({ trigger, wide, ...props }: FormDialogProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  function beginSubmit() {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(true);
    return true;
  }

  function finishSubmit() {
    submitting.current = false;
    setBusy(false);
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting.current) setOpen(next);
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent showCloseButton={!busy} className={wide ? "sm:max-w-2xl" : "sm:max-w-lg"}>
        {/* Mounted only while open, so every opening starts with a fresh form and no old errors. */}
        <DialogForm
          {...props}
          beginSubmit={beginSubmit}
          finishSubmit={finishSubmit}
          onDone={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function DialogForm({
  title,
  description,
  submitLabel,
  action,
  children,
  onDone,
  beginSubmit,
  finishSubmit,
}: Omit<FormDialogProps, "trigger" | "wide"> & {
  onDone: () => void;
  beginSubmit: () => boolean;
  finishSubmit: () => void;
}) {
  const router = useRouter();
  const notify = useFeedback();
  const [state, formAction, pending] = useActionState(
    async (previous: FormState, formData: FormData) => {
      try {
        const result = await action(previous, formData);
        if (result.ok) {
          notify(result.message ?? "Changes saved.");
          onDone();
          if (result.createdPath) router.push(result.createdPath);
        }
        return result;
      } finally {
        finishSubmit();
      }
    },
    {},
  );

  return (
    <form
      onSubmit={(event) => {
        // A failed action must leave entered values in place for correction.
        event.preventDefault();
        if (!beginSubmit()) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      noValidate
      aria-busy={pending}
      className="flex max-h-[80svh] flex-col gap-4"
    >
      <DialogHeader className="pr-7">
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <div className="-mx-4 overflow-y-auto px-4 py-1">
        <fieldset disabled={pending}>
          <FieldGroup>{children(state)}</FieldGroup>
        </fieldset>
      </div>
      {state.message && !state.ok && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <DialogClose disabled={pending} render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {pending && <LoaderCircle className="motion-safe:animate-spin" />}
          {pending ? "Saving…" : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
