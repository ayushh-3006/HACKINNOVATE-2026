import type { Metadata } from "next";
import BookTokenClient from "@/components/customer/BookTokenClient";

export const metadata: Metadata = {
  title: "Book Appointment & Get Token — QueueFlow",
  description:
    "Schedule an appointment slot or generate an instant digital queue token with estimated wait time.",
};

export default function BookPage() {
  return <BookTokenClient />;
}
