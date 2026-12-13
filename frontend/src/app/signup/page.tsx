import AuthShell from "@/components/auth/AuthShell";
import UiAuthForm from "@/components/auth/UiAuthForm";

export default function SignupPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Sign up with Google or email to get started with QueueFlow"
      switchText="Already have an account?"
      switchHref="/login"
      switchLabel="Sign in"
    >
      <UiAuthForm mode="signup" />
    </AuthShell>
  );
}
