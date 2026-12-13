import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import StaffDashboardClient from "@/components/dashboard/StaffDashboardClient";
import { getClerkServerConfigStatus } from "@/lib/clerk-server";

export const metadata: Metadata = {
  title: "Staff Dashboard — QueueFlow",
  description:
    "Manage live queues, active service counters, digital tokens, and scheduled appointments in QueueFlow.",
};

async function DashboardServerGate() {
  await connection();
  const status = getClerkServerConfigStatus();
  return (
    <StaffDashboardClient
      serverClerkConfigured={status.isConfigured}
      missingClerkKeys={status.missingKeys}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#060608] p-6 text-xs text-white/60">
          Loading dashboard...
        </div>
      }
    >
      <DashboardServerGate />
    </Suspense>
  );
}
