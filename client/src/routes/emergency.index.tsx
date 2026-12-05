import { createFileRoute } from "@tanstack/react-router";
import { EmergencyPage } from "@/features/safeher/emergency-page";
import { pageHead } from "@/features/safeher/shared";

export const Route = createFileRoute("/emergency/")({
  head: () => pageHead("Emergency Support", "Explore consent-based emergency guidance and a clearly labeled demonstration request. No responders are notified."),
  component: EmergencyPage,
});