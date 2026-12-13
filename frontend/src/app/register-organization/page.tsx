import type { Metadata } from "next";
import RegisterOrganizationClient from "@/components/auth/RegisterOrganizationClient";

export const metadata: Metadata = {
  title: "Register Organization — QueueFlow",
  description:
    "Create your QueueFlow workspace for clinics, hospitals, salons, banks, or service centers.",
};

export default function RegisterOrganizationPage() {
  return <RegisterOrganizationClient />;
}
