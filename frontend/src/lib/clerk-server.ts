import { isValidClerkPublishableKey } from "./clerk-config";

export interface ClerkServerConfigStatus {
  hasPublishableKey: boolean;
  hasSecretKey: boolean;
  isConfigured: boolean;
  missingKeys: string[];
}

export type StaffRoutingDestination =
  | { kind: "staff"; role: "ADMIN" | "STAFF" }
  | { kind: "unregistered" }
  | { kind: "inactive" }
  | { kind: "unavailable" };

const STAFF_ME_TIMEOUT_MS = 4500;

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

/**
 * Resolves the authenticated Clerk user's Staff status from the backend API
 * without trusting client-side claims or granting fallback roles.
 */
export async function resolveBackendStaffDestination(
  authToken: string | null | undefined
): Promise<StaffRoutingDestination> {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ?? "";
  if (!apiBaseUrl || !authToken) {
    return { kind: "unavailable" };
  }

  try {
    const response = await fetch(`${apiBaseUrl}/api/staff/me`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(STAFF_ME_TIMEOUT_MS),
    });

    const payload = (await response.json().catch(() => null)) as
      | {
          success?: boolean;
          data?: { role?: "ADMIN" | "STAFF"; isActive?: boolean };
          error?: { code?: string };
        }
      | null;

    if (response.ok && payload?.data?.role) {
      if (payload.data.isActive === false) {
        return { kind: "inactive" };
      }
      return { kind: "staff", role: payload.data.role };
    }

    if (response.status === 403) {
      const code = payload?.error?.code;
      if (code === "STAFF_NOT_REGISTERED") {
        return { kind: "unregistered" };
      }
      if (code === "STAFF_INACTIVE" || code === "ORGANIZATION_INACTIVE") {
        return { kind: "inactive" };
      }
    }

    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
