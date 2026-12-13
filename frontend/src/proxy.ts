import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";

const HAS_CLERK_KEYS = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
);

function isProtectedStaffPath(pathname: string): boolean {
  return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
}

const clerkProxyHandler = clerkMiddleware(async (auth, req) => {
  if (isProtectedStaffPath(req.nextUrl.pathname)) {
    await auth.protect();
  }
});

export default function proxy(req: NextRequest, event: Parameters<typeof clerkProxyHandler>[1]) {
  if (!HAS_CLERK_KEYS) {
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
