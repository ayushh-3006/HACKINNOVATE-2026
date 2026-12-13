import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import AuthShell, { clerkAppearance } from "@/components/auth/AuthShell";
import UiAuthForm from "@/components/auth/UiAuthForm";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";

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

export default function SignUpPage() {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  return (
    <AuthShell
      title="Register your organization"
      subtitle="Set up QueueFlow for your clinic, office, or service center"
      switchText="Already registered?"
      switchHref="/sign-in"
      switchLabel="Staff sign in"
    >
      {isValidClerkPublishableKey(publishableKey) ? (
        <>
          <Suspense fallback={<SignUpFallback />}>
            <SignUp
              fallbackRedirectUrl="/register-organization"
              signInUrl="/sign-in"
              appearance={{ theme: dark, ...clerkAppearance }}
            />
          </Suspense>
          <p className="mt-3 text-xs text-white/55">
            Minimum password length: 6 characters (use Google sign-up or email and password).
          </p>
        </>
      ) : (
        <UiAuthForm mode="signup" />
      )}
    </AuthShell>
  );
}
