import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import UiAuthForm from "@/components/auth/UiAuthForm";

export const metadata: Metadata = {
  title: "Staff & Admin Sign In — QueueFlow",
  description: "Sign in to the QueueFlow staff console to manage counters and live queues.",
};

export default function LoginPage() {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    redirect("/sign-in");
  }

  return (
    <AuthShell
      title="Staff & Admin Sign In"
      subtitle="Sign in to manage service counters, appointments, and live queues"
      switchText="New organization?"
      switchHref="/signup"
      switchLabel="Register organization"
    >
      <UiAuthForm mode="login" />
    </AuthShell>
  );
}
