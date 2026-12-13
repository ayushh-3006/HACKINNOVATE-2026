"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { SignOutButton, UserButton } from "@clerk/nextjs";
import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import WorkspaceShell, { type WorkspaceNavItem } from "./WorkspaceShell";

export type WorkspaceTab = "dashboard" | "listings" | "matches" | "connections";

const NAV_ITEMS: WorkspaceNavItem[] = [
  { key: "dashboard", href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "listings", href: "/listings", label: "Needs & Offers", icon: ClipboardList },
  { key: "matches", href: "/matches", label: "Matches", icon: Sparkles },
  { key: "connections", href: "/connections", label: "Connections", icon: MessageSquare },
];

export function AuthenticatedShell({
  active,
  companyName,
  companyMeta,
  children,
}: {
  active: WorkspaceTab;
  companyName?: string;
  companyMeta?: string;
  children: ReactNode;
}) {
  return (
    <WorkspaceShell
      navItems={NAV_ITEMS}
      activeKey={active}
      navAriaLabel="Workspace navigation"
      logoHref="/dashboard"
      sidebarHeader={
        companyName ? (
          <div className="rounded-2xl border border-white/10 bg-[#0e0e12] p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
              Active Business
            </div>
            <div className="mt-1 break-words text-sm font-semibold text-white">{companyName}</div>
            {companyMeta && <div className="mt-0.5 text-xs text-white/55">{companyMeta}</div>}
          </div>
        ) : undefined
      }
      headerActions={
        <>
          <UserButton />
          <SignOutButton redirectUrl="/">
            <button
              type="button"
              className="hidden items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10 sm:inline-flex"
            >
              <LogOut size={13} /> Sign out
            </button>
          </SignOutButton>
        </>
      }
      mobileExtraActions={
        <div className="sm:hidden">
          <SignOutButton redirectUrl="/">
            <button
              type="button"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
            >
              <LogOut size={13} /> Sign out
            </button>
          </SignOutButton>
        </div>
      }
    >
      {children}
    </WorkspaceShell>
  );
}

/** Legacy header export retained for compatibility; authenticated pages use AuthenticatedShell. */
export default function WorkspaceHeader({ active }: { active: WorkspaceTab }) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060608]/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <BrandLogo hrefOverride="/dashboard" />
        <nav aria-label="Workspace navigation" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const isCurrent = item.key === active;
            return (
              <Link
                key={item.key}
                href={item.href ?? "/dashboard"}
                aria-current={isCurrent ? "page" : undefined}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  isCurrent
                    ? "bg-white/15 text-white"
                    : "text-white/60 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <UserButton />
          <SignOutButton redirectUrl="/">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
            >
              <LogOut size={13} /> Sign out
            </button>
          </SignOutButton>
        </div>
      </div>
    </header>
  );
}
