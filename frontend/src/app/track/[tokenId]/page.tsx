import { Suspense } from "react";
import type { Metadata } from "next";
import TrackTokenClient from "@/components/customer/TrackTokenClient";
import PublicShell from "@/components/layout/PublicShell";
import { StateNotice } from "@/components/ui/QueuePrimitives";

export const metadata: Metadata = {
  title: "Track Digital Token — QueueFlow",
  description:
    "Track live queue position, currently serving counter numbers, and estimated waiting time.",
};

function TrackTokenFallback() {
  return (
    <PublicShell active="track">
      <StateNotice
        kind="loading"
        title="Loading token tracker"
        message="Fetching digital token status and counter information..."
      />
    </PublicShell>
  );
}

export default function TrackTokenPage() {
  return (
    <Suspense fallback={<TrackTokenFallback />}>
      <TrackTokenClient />
    </Suspense>
  );
}
