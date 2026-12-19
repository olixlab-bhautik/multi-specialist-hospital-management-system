import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = { title: "Sign in · Hospital Management" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold">Hospital Management</h1>
        <p className="mb-6 mt-1 text-sm text-slate-500">Sign in with your staff account.</p>
        <LoginForm />
      </div>
    </main>
  );
}
