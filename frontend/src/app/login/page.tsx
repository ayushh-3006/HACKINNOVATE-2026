import AuthShell from "@/components/auth/AuthShell";
import UiAuthForm from "@/components/auth/UiAuthForm";

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your QueueFlow account"
      switchText="New here?"
      switchHref="/signup"
      switchLabel="Create an account"
    >
      <UiAuthForm mode="login" />
    </AuthShell>
  );
}
