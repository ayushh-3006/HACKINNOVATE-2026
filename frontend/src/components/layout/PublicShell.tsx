"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu, Ticket, Tv, Search, X } from "lucide-react";
import BrandLogo from "./BrandLogo";

export type PublicNavKey = "book" | "queue" | "track";

const PUBLIC_NAV_ITEMS: { key: PublicNavKey; href: string; label: string }[] = [
  { key: "book", href: "/book", label: "Book & Token" },
  { key: "queue", href: "/queue", label: "Live Queue" },
  { key: "track", href: "/track/A-104", label: "Track Token" },
];

export default function PublicShell({
  active,
  children,
}: {
  active?: PublicNavKey;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <div className="flex min-h-dvh flex-col bg-[#060608] text-[#f5f5f7]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060608]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo
              hrefOverride="/"
              className="inline-flex shrink-0 items-center gap-2 rounded-md text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            />
            <span className="hidden rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-white/70 sm:inline-flex">
              Visitor Portal
            </span>
          </div>

          <nav aria-label="Customer navigation" className="hidden items-center gap-1 md:flex">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const isCurrent = item.key === active;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isCurrent
                      ? "bg-white/15 text-white"
                      : "text-white/65 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="hidden rounded-lg px-3 py-1.5 text-xs font-medium text-white/70 transition hover:bg-white/[0.06] hover:text-white sm:inline-flex"
            >
              Staff Login
            </Link>
            <Link
              href="/book"
              className="hidden items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#050505] transition hover:bg-white/90 sm:inline-flex"
            >
              <Ticket size={13} /> Get Token
            </Link>
            <button
              type="button"
              aria-expanded={mobileOpen}
              aria-controls="public-mobile-nav"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-white/85 hover:bg-white/10 md:hidden"
            >
              {mobileOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            id="public-mobile-nav"
            className="border-t border-white/10 bg-[#060608]/95 px-4 py-3 md:hidden"
          >
            <nav aria-label="Mobile customer navigation" className="flex flex-col gap-1">
              {PUBLIC_NAV_ITEMS.map((item) => {
                const isCurrent = item.key === active;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`rounded-xl px-3 py-2 text-xs font-medium ${
                      isCurrent
                        ? "bg-white/15 text-white"
                        : "text-white/70 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white"
                >
                  Staff Login
                </Link>
                <Link
                  href="/book"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#050505]"
                >
                  Get Token
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-white/10 bg-[#060608]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-white/85">QueueFlow</span>
            <span>·</span>
            <span>PS 1.11 · Smart Digital Queue &amp; Appointment Management</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/" className="hover:text-white">
              Home
            </Link>
            <Link href="/book" className="inline-flex items-center gap-1 hover:text-white">
              <Ticket size={12} /> Book &amp; Token
            </Link>
            <Link href="/queue" className="inline-flex items-center gap-1 hover:text-white">
              <Tv size={12} /> Live Queue
            </Link>
            <Link href="/track/A-104" className="inline-flex items-center gap-1 hover:text-white">
              <Search size={12} /> Track Token
            </Link>
            <Link href="/login" className="hover:text-white">
              Staff Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
