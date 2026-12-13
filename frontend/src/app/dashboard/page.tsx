import type { Metadata } from "next";
import StaffDashboardClient from "@/components/dashboard/StaffDashboardClient";

export const metadata: Metadata = {
  title: "Staff Dashboard — QueueFlow",
  description:
    "Manage live queues, active service counters, digital tokens, and scheduled appointments in QueueFlow.",
};

export default function DashboardPage() {
  return <StaffDashboardClient />;
}
