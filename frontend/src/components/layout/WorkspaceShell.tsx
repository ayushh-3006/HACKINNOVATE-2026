"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu, X, type LucideIcon } from "lucide-react";
import BrandLogo from "./BrandLogo";

export interface WorkspaceNavItem {
  key: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  badge?: string | number;
  onClick?: () => void;
}

interface WorkspaceShellProps {
  navItems: WorkspaceNavItem[];
  activeKey: string;
  navAriaLabel: string;
  logoHref?: string;
  onLogoClick?: () => void;
  headerBadge?: ReactNode;
  headerActions?: ReactNode;
  mobileExtraActions?: ReactNode;
  sidebarHeader?: ReactNode;
  sidebarFooter?: ReactNode;
  mobileSubnav?: ReactNode;
  children: ReactNode;
}

/**
 * Shared logged-in workspace shell used by both authenticated routes and the public /demo sandbox:
 * sticky top header, desktop left sidebar navigation, mobile drawer, and overflow-safe main column.
 */
export default function WorkspaceShell({
  navItems,
  activeKey,
  navAriaLabel,
  logoHref,
  onLogoClick,
  headerBadge,
  headerActions,
  mobileExtraActions,
  sidebarHeader,
  sidebarFooter,
  mobileSubnav,
  children,
}: WorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  function renderNavItem(item: WorkspaceNavItem, onDone?: () => void) {
    const Icon = item.icon;
    const isCurrent = item.key === activeKey;
    const classes = `flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
      isCurrent
        ? "bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
        : "text-white/65 hover:bg-white/[0.06] hover:text-white"
    }`;

    const inner = (
      <>
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon size={15} className={isCurrent ? "shrink-0 text-indigo-300" : "shrink-0"} />
          <span className="truncate">{item.label}</span>
        </span>
        {item.badge !== undefined && (
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              isCurrent ? "bg-white/20 text-white" : "bg-white/[0.08] text-white/70"
            }`}
          >
            {item.badge}
          </span>
        )}
      </>
    );

    if (item.href) {
      return (
        <Link
          key={item.key}
          href={item.href}
          aria-current={isCurrent ? "page" : undefined}
          onClick={onDone}
          className={classes}
        >
          {inner}
        </Link>
      );
    }

    return (
      <button
        key={item.key}
        type="button"
        aria-current={isCurrent ? "page" : undefined}
        onClick={() => {
          item.onClick?.();
          onDone?.();
        }}
        className={classes}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className="min-h-dvh bg-[#060608] text-[#f5f5f7]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060608]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3">
            <BrandLogo
              hrefOverride={logoHref}
              onClick={onLogoClick}
              className="inline-flex shrink-0 items-center gap-2 rounded-md font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            />
            {headerBadge}
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {headerActions}
            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="workspace-mobile-nav"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-white/85 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 lg:hidden"
            >
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            id="workspace-mobile-nav"
            className="border-t border-white/10 bg-[#060608]/95 px-4 py-3 lg:hidden"
          >
            <nav aria-label={`Mobile ${navAriaLabel}`} className="flex flex-col gap-1">
              {navItems.map((item) => renderNavItem(item, () => setMobileMenuOpen(false)))}
            </nav>
            {mobileExtraActions && (
              <div className="mt-3 border-t border-white/10 pt-3">{mobileExtraActions}</div>
            )}
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-7xl items-start gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-8">
        <aside className="sticky top-20 hidden w-60 shrink-0 flex-col gap-4 lg:flex">
          {sidebarHeader}
          <nav
            aria-label={navAriaLabel}
            className="flex flex-col gap-1 rounded-2xl border border-white/10 bg-[#0e0e12] p-2.5"
          >
            {navItems.map((item) => renderNavItem(item))}
          </nav>
          {sidebarFooter}
        </aside>

        <main className="min-w-0 flex-1 space-y-6">
          {mobileSubnav}
          {children}
        </main>
      </div>
    </div>
  );
}
