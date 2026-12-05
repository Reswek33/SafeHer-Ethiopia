import { createFileRoute } from "@tanstack/react-router";
import { EmergencyStatusPage } from "@/features/safeher/emergency-page";
import { pageHead } from "@/features/safeher/shared";

export const Route = createFileRoute("/emergency/status")({
  head: () => pageHead("Emergency Demo Request Status", "View your local demonstration reference and status. No emergency assistance is dispatched and no responders are notified."),
  component: EmergencyStatusPage,
});