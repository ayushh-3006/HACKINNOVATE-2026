import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import StaffDashboardClient from "@/components/dashboard/StaffDashboardClient";
import type { StaffSection } from "@/components/layout/StaffShell";
import { getClerkServerConfigStatus } from "@/lib/clerk-server";

export const metadata: Metadata = {
  title: "Staff Dashboard — QueueFlow",
  description:
    "Manage live queues, active service counters, digital tokens, and scheduled appointments in QueueFlow.",
};

const VALID_SECTIONS = new Set<StaffSection>([
  "overview",
  "tokens",
  "counters",
  "services",
  "staff",
  "setup",
]);

function parseInitialSection(raw?: string | string[]): StaffSection {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && VALID_SECTIONS.has(value as StaffSection)
    ? (value as StaffSection)
    : "overview";
}

async function DashboardServerGate({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  await connection();
  const status = getClerkServerConfigStatus();
  const resolvedSearch = await searchParams;
  return (
    <StaffDashboardClient
      serverClerkConfigured={status.isConfigured}
      missingClerkKeys={status.missingKeys}
      initialSection={parseInitialSection(resolvedSearch.section)}
    />
  );
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#060608] p-6 text-xs text-white/60">
          Loading dashboard...
        </div>
      }
    >
      <DashboardServerGate searchParams={searchParams} />
    </Suspense>
  );
}
