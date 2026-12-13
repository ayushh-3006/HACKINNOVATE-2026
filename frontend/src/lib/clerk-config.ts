/**
 * Client-safe validation for Clerk publishable keys.
 * Rejects empty strings and template placeholders from .env.example.
 */
export function isValidClerkPublishableKey(key?: string | null): boolean {
  const trimmed = key?.trim() ?? "";
  if (!trimmed) return false;
  if (trimmed.includes("your_publishable_key") || trimmed.includes("placeholder")) {
    return false;
  }
  return trimmed.startsWith("pk_test_") || trimmed.startsWith("pk_live_");
}
