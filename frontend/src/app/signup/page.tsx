import { Suspense } from "react";
import type { Metadata } from "next";
import { SignUp } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import AuthShell, { clerkAppearance } from "@/components/auth/AuthShell";
import UiAuthForm from "@/components/auth/UiAuthForm";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";

export const metadata: Metadata = {
  title: "Register Organization — QueueFlow",
  description: "Register your organization on QueueFlow to manage digital queues and appointments.",
};

function SignUpFallback() {
  return (
    <div
      role="status"
      aria-label="Loading registration form"
      className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0e0e12] p-5"
    >
      <div className="h-10 w-full animate-pulse rounded-[10px] bg-[#15151b]" />
      <div className="h-10 w-full animate-pulse rounded-[10px] bg-[#15151b]" />
      <div className="h-10 w-full animate-pulse rounded-[10px] bg-white/15" />
    </div>
  );
}

export default function SignupPage() {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  return (
    <AuthShell
      title="Register your organization"
      subtitle="Set up QueueFlow for your clinic, office, or service center"
      switchText="Already registered?"
      switchHref="/login"
      switchLabel="Staff sign in"
    >
      {isValidClerkPublishableKey(publishableKey) ? (
        <Suspense fallback={<SignUpFallback />}>
          <SignUp
            routing="hash"
            fallbackRedirectUrl="/register-organization"
            signInUrl="/sign-in"
            appearance={{ theme: dark, ...clerkAppearance }}
          />
        </Suspense>
      ) : (
        <UiAuthForm mode="signup" />
      )}
    </AuthShell>
  );
}
