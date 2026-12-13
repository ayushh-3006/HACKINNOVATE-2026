import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import AuthShell, { clerkAppearance } from "@/components/auth/AuthShell";
import UiAuthForm from "@/components/auth/UiAuthForm";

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

export default function SignInPage() {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your QueueFlow account"
      switchText="New here?"
      switchHref="/sign-up"
      switchLabel="Create an account"
    >
      {publishableKey ? (
        <Suspense fallback={<SignInFallback />}>
          <SignIn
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
