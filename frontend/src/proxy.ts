import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import {
  getClerkServerConfigStatus,
  resolveBackendStaffDestination,
} from "./lib/clerk-server";

function isProtectedStaffPath(pathname: string): boolean {
  return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
}

function isProtectedOnboardingPath(pathname: string): boolean {
  return (
    pathname === "/register-organization" || pathname.startsWith("/register-organization/")
  );
}

function isProtectedAuthRoute(pathname: string): boolean {
  return isProtectedStaffPath(pathname) || isProtectedOnboardingPath(pathname);
}

function isLandingOrAuthEntryPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/signup" ||
    pathname.startsWith("/signup/") ||
    pathname === "/sign-in" ||
    pathname === "/sign-up"
  );
}

function getSafeReturnUrl(req: NextRequest): string | null {
  const raw = req.nextUrl.searchParams.get("redirect_url")?.trim();
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return null;
  }
  try {
    const parsed = new URL(raw, req.nextUrl.origin);
    if (parsed.origin !== req.nextUrl.origin) {
      return null;
    }
    const targetPath = parsed.pathname;
    if (
      isLandingOrAuthEntryPath(targetPath) ||
      targetPath.startsWith("/sign-in/") ||
      targetPath.startsWith("/sign-up/")
    ) {
      return null;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

function buildMissingConfigResponse(req: NextRequest, missingKeys: string[]): NextResponse {
  const isOnboarding = isProtectedOnboardingPath(req.nextUrl.pathname);
  const missingList = missingKeys.join(", ");
  const title = isOnboarding
    ? "Organization registration requires Clerk configuration"
    : "Staff authentication is unavailable";
  const detail = `Required server Clerk environment variable(s) missing or set to placeholder values: ${missingList}. Configure them in frontend/.env.local (or Vercel environment variables) and restart the Next.js server.`;

  const accept = req.headers.get("accept") ?? "";
  if (!accept.includes("text/html")) {
    return NextResponse.json(
      {
        success: false,
        message: `${title}. ${detail}`,
        error: {
          code: "CLERK_NOT_CONFIGURED",
          missingKeys,
        },
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} — QueueFlow</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#060608;color:#f5f5f7;font-family:system-ui,-apple-system,sans-serif;padding:24px;">
  <main style="max-width:520px;width:100%;border:1px solid rgba(251,113,133,0.35);background:#0e0e12;border-radius:16px;padding:24px;">
    <p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#fda4af;">Clerk Configuration Missing (503)</p>
    <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;">${title}</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:rgba(245,245,247,0.75);">${detail}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;">
      <a href="/" style="display:inline-block;background:#ffffff;color:#050505;text-decoration:none;font-size:13px;font-weight:600;padding:9px 14px;border-radius:10px;">Return Home</a>
      <a href="/queue" style="display:inline-block;border:1px solid rgba(255,255,255,0.16);color:#f5f5f7;text-decoration:none;font-size:13px;font-weight:500;padding:9px 14px;border-radius:10px;">Open Public Queue</a>
    </div>
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

const clerkProxyHandler = clerkMiddleware(async (auth, req) => {
  const pathname = req.nextUrl.pathname;

  if (isProtectedAuthRoute(pathname)) {
    await auth.protect();
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return;
  }

  const isAuthOrLanding = isLandingOrAuthEntryPath(pathname);
  const isDashboard = isProtectedStaffPath(pathname);
  const isOnboarding = isProtectedOnboardingPath(pathname);

  if (!isAuthOrLanding && !isDashboard && !isOnboarding) {
    return;
  }

  const session = await auth();
  if (!session.userId) {
    return;
  }

  const token = await session.getToken().catch(() => null);
  const dest = await resolveBackendStaffDestination(token);

  if (isAuthOrLanding) {
    if (dest.kind === "unregistered") {
      return NextResponse.redirect(new URL("/register-organization", req.url));
    }

    if (dest.kind === "staff") {
      const safeReturn = getSafeReturnUrl(req);
      const target =
        safeReturn && !isProtectedOnboardingPath(safeReturn.split("?")[0])
          ? safeReturn
          : "/dashboard";
      return NextResponse.redirect(new URL(target, req.url));
    }

    // Inactive staff or temporary backend unavailability: route to /dashboard,
    // which renders an explicit blocked/retry state without redirecting back to /.
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  if (isDashboard && dest.kind === "unregistered") {
    return NextResponse.redirect(new URL("/register-organization", req.url));
  }

  if (isOnboarding && (dest.kind === "staff" || dest.kind === "inactive")) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }
});

export default function proxy(req: NextRequest, event: Parameters<typeof clerkProxyHandler>[1]) {
  const status = getClerkServerConfigStatus();

  if (!status.isConfigured) {
    if (isProtectedAuthRoute(req.nextUrl.pathname)) {
      return buildMissingConfigResponse(req, status.missingKeys);
    }
    return NextResponse.next();
  }

  return clerkProxyHandler(req, event);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
