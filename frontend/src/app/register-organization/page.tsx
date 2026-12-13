import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import RegisterOrganizationClient from "@/components/auth/RegisterOrganizationClient";
import { getClerkServerConfigStatus } from "@/lib/clerk-server";

export const metadata: Metadata = {
  title: "Register Organization — QueueFlow",
  description:
    "Create your QueueFlow workspace for clinics, hospitals, salons, banks, or service centers.",
};

async function RegisterOrganizationServerGate() {
  await connection();
  const status = getClerkServerConfigStatus();
  return (
    <RegisterOrganizationClient
      serverClerkConfigured={status.isConfigured}
      missingClerkKeys={status.missingKeys}
    />
  );
}

export default function RegisterOrganizationPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#060608] p-6 text-xs text-white/60">
          Loading organization registration...
        </div>
      }
    >
      <RegisterOrganizationServerGate />
    </Suspense>
  );
}
