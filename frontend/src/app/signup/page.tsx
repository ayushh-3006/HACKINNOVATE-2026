import type { Metadata } from "next";
import AuthShell from "@/components/auth/AuthShell";
import UiAuthForm from "@/components/auth/UiAuthForm";

export const metadata: Metadata = {
  title: "Register Organization — QueueFlow",
  description: "Register your organization on QueueFlow to manage digital queues and appointments.",
};

export default function SignupPage() {
  return (
    <AuthShell
      title="Register your organization"
      subtitle="Set up QueueFlow for your clinic, office, or service center"
      switchText="Already registered?"
      switchHref="/login"
      switchLabel="Staff sign in"
    >
      <UiAuthForm mode="signup" />
    </AuthShell>
  );
}
