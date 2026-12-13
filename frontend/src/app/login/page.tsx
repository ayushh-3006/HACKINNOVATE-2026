import { Suspense } from "react";
import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import AuthShell, { clerkAppearance } from "@/components/auth/AuthShell";
import UiAuthForm from "@/components/auth/UiAuthForm";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";

export const metadata: Metadata = {
  title: "Staff & Admin Sign In — QueueFlow",
  description: "Sign in to the QueueFlow staff console to manage counters and live queues.",
};

function SignInFallback() {
  return (
    <div
      role="status"
      aria-label="Loading sign-in form"
      className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0e0e12] p-5"
    >
      <div className="h-10 w-full animate-pulse rounded-[10px] bg-[#15151b]" />
      <div className="h-10 w-full animate-pulse rounded-[10px] bg-[#15151b]" />
      <div className="h-10 w-full animate-pulse rounded-[10px] bg-white/15" />
    </div>
  );
}

export default function LoginPage() {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  return (
    <AuthShell
      title="Staff & Admin Sign In"
      subtitle="Sign in to manage service counters, appointments, and live queues"
      switchText="New organization?"
      switchHref="/signup"
      switchLabel="Register organization"
    >
      {isValidClerkPublishableKey(publishableKey) ? (
        <Suspense fallback={<SignInFallback />}>
          <SignIn
            routing="hash"
            fallbackRedirectUrl="/dashboard"
            signUpUrl="/sign-up"
            appearance={{ theme: dark, ...clerkAppearance }}
          />
        </Suspense>
      ) : (
        <UiAuthForm mode="login" />
      )}
    </AuthShell>
  );
}
