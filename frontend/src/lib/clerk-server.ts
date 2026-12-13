import { isValidClerkPublishableKey } from "./clerk-config";

export interface ClerkServerConfigStatus {
  hasPublishableKey: boolean;
  hasSecretKey: boolean;
  isConfigured: boolean;
  missingKeys: string[];
}

/**
 * Server-only Clerk key validation. Never import this file from "use client" modules.
 */
export function isValidClerkSecretKey(key?: string | null): boolean {
  const trimmed = key?.trim() ?? "";
  if (!trimmed) return false;
  if (trimmed.includes("your_secret_key") || trimmed.includes("placeholder")) {
    return false;
  }
  return trimmed.startsWith("sk_test_") || trimmed.startsWith("sk_live_");
}

export function getClerkServerConfigStatus(): ClerkServerConfigStatus {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = process.env.CLERK_SECRET_KEY;
  const hasPublishableKey = isValidClerkPublishableKey(publishableKey);
  const hasSecretKey = isValidClerkSecretKey(secretKey);

  return {
    hasPublishableKey,
    hasSecretKey,
    isConfigured: hasPublishableKey && hasSecretKey,
    missingKeys: [
      ...(!hasPublishableKey ? ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"] : []),
      ...(!hasSecretKey ? ["CLERK_SECRET_KEY"] : []),
    ],
  };
}
