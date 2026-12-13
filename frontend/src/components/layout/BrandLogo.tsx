"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { Ticket } from "lucide-react";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";
import { resolveLogoDestination } from "@/lib/navigation";

const HAS_CLERK_KEY = isValidClerkPublishableKey(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);

interface BrandLogoProps {
  /** Explicit destination override (e.g. "/demo" in DemoWorkspace or "/dashboard" in AuthenticatedShell). */
  hrefOverride?: string;
  onClick?: () => void;
  className?: string;
  markClassName?: string;
  iconSize?: number;
  suffix?: ReactNode;
}

function LogoInner({
  markClassName = "inline-flex h-6 w-6 items-center justify-center rounded-md bg-white text-black",
  iconSize = 13,
  suffix,
}: Pick<BrandLogoProps, "markClassName" | "iconSize" | "suffix">) {
  return (
    <>
      <span className={markClassName}>
        <Ticket size={iconSize} />
      </span>
      <span>QueueFlow</span>
      {suffix}
    </>
  );
}

function ClerkAwareBrandLogo({
  onClick,
  className = "inline-flex shrink-0 items-center gap-2 font-bold text-white",
  markClassName,
  iconSize,
  suffix,
}: Omit<BrandLogoProps, "hrefOverride">) {
  const { isLoaded, userId } = useAuth();
  const targetHref = resolveLogoDestination({ isLoaded, isSignedIn: Boolean(userId) });

  if (!targetHref) {
    return (
      <span className={className} aria-label="QueueFlow" aria-busy="true">
        <LogoInner markClassName={markClassName} iconSize={iconSize} suffix={suffix} />
      </span>
    );
  }

  const label = targetHref === "/dashboard" ? "QueueFlow dashboard" : "QueueFlow home";

  return (
    <Link href={targetHref} onClick={onClick} className={className} aria-label={label}>
      <LogoInner markClassName={markClassName} iconSize={iconSize} suffix={suffix} />
    </Link>
  );
}

/**
 * Shared QueueFlow brand mark with context-aware navigation:
 * - Explicit override (e.g. "/demo" inside DemoWorkspace, "/dashboard" inside workspace shell)
 * - Otherwise routes signed-in Clerk users to "/dashboard" and signed-out users to "/".
 */
export default function BrandLogo({
  hrefOverride,
  onClick,
  className = "inline-flex shrink-0 items-center gap-2 font-bold text-white",
  markClassName,
  iconSize,
  suffix,
}: BrandLogoProps) {
  if (hrefOverride) {
    const label =
      hrefOverride === "/demo"
        ? "QueueFlow demo overview"
        : hrefOverride === "/dashboard"
          ? "QueueFlow dashboard"
          : "QueueFlow home";

    return (
      <Link href={hrefOverride} onClick={onClick} className={className} aria-label={label}>
        <LogoInner markClassName={markClassName} iconSize={iconSize} suffix={suffix} />
      </Link>
    );
  }

  if (!HAS_CLERK_KEY) {
    return (
      <Link href="/" onClick={onClick} className={className} aria-label="QueueFlow home">
        <LogoInner markClassName={markClassName} iconSize={iconSize} suffix={suffix} />
      </Link>
    );
  }

  return (
    <ClerkAwareBrandLogo
      onClick={onClick}
      className={className}
      markClassName={markClassName}
      iconSize={iconSize}
      suffix={suffix}
    />
  );
}
