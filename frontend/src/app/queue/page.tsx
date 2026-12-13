import type { Metadata } from "next";
import PublicQueueClient from "@/components/customer/PublicQueueClient";

export const metadata: Metadata = {
  title: "Live Queue Display — QueueFlow",
  description:
    "View currently serving tokens, active counters, and waiting visitors in real time on QueueFlow.",
};

export default function PublicQueuePage() {
  return <PublicQueueClient />;
}
