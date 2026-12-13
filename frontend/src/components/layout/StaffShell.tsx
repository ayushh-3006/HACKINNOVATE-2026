"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { SignOutButton, UserButton } from "@clerk/nextjs";
import {
  Building2,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  MonitorCheck,
  Ticket,
  Tv,
  Users,
  Wrench,
} from "lucide-react";
import WorkspaceShell, { type WorkspaceNavItem } from "./WorkspaceShell";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";
import { getInitials, type StaffProfileInfo } from "@/lib/staff-queue-service";

export type StaffSection = "overview" | "tokens" | "counters" | "services" | "staff" | "setup";

const HAS_CLERK_KEY = isValidClerkPublishableKey(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);

export default function StaffShell({
  activeSection,
  onSelectSection,
  waitingCount,
  activeCountersCount,
  staffProfile,
  fallbackUserName,
  children,
}: {
  activeSection: StaffSection;
  onSelectSection: (section: StaffSection) => void;
  waitingCount: number;
  activeCountersCount: number;
  staffProfile: StaffProfileInfo | null;
  fallbackUserName?: string | null;
  children: ReactNode;
}) {
  const displayName = staffProfile?.name ?? fallbackUserName ?? "Staff Member";
  const displayRole = staffProfile?.role ?? "Queue Staff";
  const initials = staffProfile?.initials ?? getInitials(displayName);
  const orgSlugQuery = staffProfile?.organization?.slug
    ? `?org=${encodeURIComponent(staffProfile.organization.slug)}`
    : "";

  const navItems: WorkspaceNavItem[] = [
    {
      key: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      onClick: () => onSelectSection("overview"),
    },
    {
      key: "tokens",
      label: "Recent Tokens",
      icon: Ticket,
      badge: waitingCount,
      onClick: () => onSelectSection("tokens"),
    },
    {
      key: "counters",
      label: "Service Counters",
      icon: MonitorCheck,
      badge: activeCountersCount,
      onClick: () => onSelectSection("counters"),
    },
    ...(staffProfile?.role === "ADMIN"
      ? [
          {
            key: "services",
            label: "Services",
            icon: Wrench,
            onClick: () => onSelectSection("services"),
          },
          {
            key: "staff",
            label: "Staff",
            icon: Users,
            onClick: () => onSelectSection("staff"),
          },
          {
            key: "setup",
            label: "Organization Setup",
            icon: Building2,
            onClick: () => onSelectSection("setup"),
          },
        ]
      : []),
  ];

  return (
    <WorkspaceShell
      navItems={navItems}
      activeKey={activeSection}
      navAriaLabel="Staff dashboard navigation"
      logoHref="/dashboard"
      headerBadge={
        <span className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
          Staff Console
        </span>
      }
      sidebarHeader={
        <div className="rounded-2xl border border-white/10 bg-[#0e0e12] p-3.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
            {staffProfile?.organization?.businessTypeLabel ?? "Organization Account"}
          </div>
          <div className="mt-1 truncate text-sm font-semibold text-white">
            {staffProfile?.organization?.name ?? displayName}
          </div>
          <div className="mt-0.5 truncate text-xs text-white/55">
            {staffProfile
              ? `${displayName} · ${staffProfile.role}`
              : "Checking backend staff role..."}
          </div>
        </div>
      }
      sidebarFooter={
        <div className="space-y-2 rounded-2xl border border-white/10 bg-[#0e0e12] p-3">
          <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
            Public Views
          </div>
          <Link
            href={`/queue${orgSlugQuery}`}
            className="flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-white/75 transition hover:bg-white/[0.06] hover:text-white"
          >
            <span className="flex items-center gap-2">
              <Tv size={14} className="text-emerald-300" />
              Live Queue Display
            </span>
            <ExternalLink size={12} className="text-white/40" />
          </Link>
          <Link
            href={`/book${orgSlugQuery}`}
            className="flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-white/75 transition hover:bg-white/[0.06] hover:text-white"
          >
            <span className="flex items-center gap-2">
              <Ticket size={14} className="text-indigo-300" />
              Customer Booking
            </span>
            <ExternalLink size={12} className="text-white/40" />
          </Link>
        </div>
      }
      headerActions={
        <div className="flex items-center gap-2.5">
          <Link
            href={`/queue${orgSlugQuery}`}
            className="hidden items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 transition hover:bg-white/10 md:inline-flex"
          >
            <Tv size={13} className="text-emerald-300" /> Public Queue
          </Link>

          <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-[#0e0e12] px-2.5 py-1 sm:flex">
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/25 text-[10px] font-bold text-indigo-200"
            >
              {initials}
            </span>
            <div className="leading-tight">
              <div className="max-w-[140px] truncate text-xs font-semibold text-white">
                {displayName}
              </div>
              <div className="text-[10px] text-white/50">{displayRole}</div>
            </div>
          </div>

          {HAS_CLERK_KEY ? (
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
          ) : (
            <Link
              href="/sign-in"
              className="hidden items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 transition hover:bg-white/10 sm:inline-flex"
            >
              <LogOut size={13} /> Sign out
            </Link>
          )}
        </div>
      }
      mobileExtraActions={
        <div className="space-y-3 lg:hidden">
          <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0e0e12] p-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-indigo-500/25 text-xs font-bold text-indigo-200"
            >
              {initials}
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-white">{displayName}</div>
              <div className="text-[11px] text-white/55">{displayRole}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/queue"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/85"
            >
              <Tv size={13} /> Public Queue
            </Link>
            {HAS_CLERK_KEY ? (
              <SignOutButton redirectUrl="/">
                <button
                  type="button"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/85"
                >
                  <LogOut size={13} /> Sign out
                </button>
              </SignOutButton>
            ) : (
              <Link
                href="/sign-in"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/85"
              >
                <LogOut size={13} /> Sign out
              </Link>
            )}
          </div>
        </div>
      }
    >
      {children}
    </WorkspaceShell>
  );
}
