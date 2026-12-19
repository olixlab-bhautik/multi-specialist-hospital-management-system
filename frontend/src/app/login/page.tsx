import { Activity, HeartPulse, ShieldCheck, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = { title: "Sign in · Hospital Management" };

const highlights = [
  { icon: Stethoscope, text: "Departments, staff and doctors in one place" },
  { icon: ShieldCheck, text: "Role-based access checked on every request" },
  { icon: Activity, text: "Every sensitive change is audited" },
];

export default function LoginPage() {
  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div
          aria-hidden
          className="absolute -right-24 -top-24 size-96 rounded-full bg-sidebar-primary/20 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute -bottom-32 -left-16 size-96 rounded-full bg-sidebar-accent/60 blur-3xl"
        />
        <div className="relative flex items-center gap-2 text-lg font-semibold">
          <span className="flex size-9 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <HeartPulse className="size-5" />
          </span>
          Hospital Management
        </div>
        <div className="relative space-y-6">
          <h2 className="max-w-md text-3xl font-semibold leading-tight">
            Run every department of a multi-speciality hospital from one place.
          </h2>
          <ul className="space-y-3">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sidebar-foreground/85">
                <Icon className="size-5 text-sidebar-primary" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-sidebar-foreground/60">
          Learning project · synthetic data only
        </p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2 font-semibold lg:hidden">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <HeartPulse className="size-4" />
            </span>
            Hospital Management
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Welcome back</CardTitle>
              <CardDescription>Sign in with your staff account.</CardDescription>
            </CardHeader>
            <CardContent>
              <LoginForm />
            </CardContent>
          </Card>
          <p className="text-center text-xs text-muted-foreground">
            No account? Ask your hospital admin to add you as staff.
          </p>
        </div>
      </section>
    </main>
  );
}
