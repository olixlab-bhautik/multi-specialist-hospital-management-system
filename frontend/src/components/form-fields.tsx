"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

interface BaseFieldProps {
  name: string;
  label: string;
  error?: string;
  hint?: string;
}

type FieldMessage = Pick<BaseFieldProps, "label" | "error" | "hint">;

function FieldShell({
  id,
  label,
  error,
  hint,
  children,
}: FieldMessage & { id: string; children: ReactNode }) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {hint && !error && <FieldDescription id={`${id}-message`}>{hint}</FieldDescription>}
      {error && <FieldError id={`${id}-message`}>{error}</FieldError>}
    </Field>
  );
}

export function TextField({
  name,
  label,
  error,
  hint,
  id: inputId,
  ...inputProps
}: BaseFieldProps & Omit<ComponentProps<"input">, "name">) {
  const uniqueId = useId();
  const id = inputId ?? uniqueId;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <Input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-message` : undefined}
        {...inputProps}
      />
    </FieldShell>
  );
}

export function PasswordField({
  name,
  label,
  error,
  hint,
  autoComplete,
}: BaseFieldProps & { autoComplete: "new-password" | "current-password" }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? "Hide password" : "Show password";

  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-message` : undefined}
          className="pr-9"
        />
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={toggleLabel}
          aria-controls={id}
          title={toggleLabel}
          className="absolute top-1/2 right-0.5 -translate-y-1/2 text-muted-foreground"
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </Button>
      </div>
    </FieldShell>
  );
}

export function TextareaField({
  name,
  label,
  error,
  hint,
  id: inputId,
  ...textareaProps
}: BaseFieldProps & Omit<ComponentProps<"textarea">, "name">) {
  const uniqueId = useId();
  const id = inputId ?? uniqueId;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <Textarea
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-message` : undefined}
        {...textareaProps}
      />
    </FieldShell>
  );
}

export function SelectField({
  name,
  label,
  error,
  hint,
  id: inputId,
  children,
  ...selectProps
}: BaseFieldProps & Omit<ComponentProps<"select">, "name" | "size">) {
  const uniqueId = useId();
  const id = inputId ?? uniqueId;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <NativeSelect
        id={id}
        name={name}
        className="w-full"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-message` : undefined}
        {...selectProps}
      >
        {children}
      </NativeSelect>
    </FieldShell>
  );
}
