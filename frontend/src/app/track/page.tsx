import type { Metadata } from "next";
import TrackTokenClient from "@/components/customer/TrackTokenClient";

export const metadata: Metadata = {
  title: "Track Digital Token — QueueFlow",
  description:
    "Look up your QueueFlow digital token to view live queue position, serving counter, and estimated wait time.",
};

export default function TrackLookupPage() {
  return <TrackTokenClient />;
}
