"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import { useActionState } from "react";
import { ReloadPageButton } from "@/components/reload-page-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { login } from "./actions";

export function LoginForm() {
  // useActionState keeps the action's last result (errors) and tells us while it is pending.
  const [state, formAction, pending] = useActionState(login, {});

  return (
    <form action={formAction} noValidate>
      <FieldGroup>
        <Field data-invalid={state.error ? true : undefined}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="you@hospital.example"
            required
            defaultValue={state.email}
            aria-invalid={state.error ? true : undefined}
          />
        </Field>
        <Field data-invalid={state.error ? true : undefined}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={state.error ? true : undefined}
          />
        </Field>
        {state.error && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending && <LoaderCircle className="animate-spin" />}
          {pending ? "Signing in…" : "Sign in"}
        </Button>
        <div className="flex justify-end">
          <ReloadPageButton disabled={pending} />
        </div>
      </FieldGroup>
    </form>
  );
}
