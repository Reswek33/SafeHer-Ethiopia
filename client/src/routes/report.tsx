import { createFileRoute } from "@tanstack/react-router";
import { ReportPage } from "@/features/safeher/report-page";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/report")({
  head: () =>
    pageHead(
      "Confidential Reporting",
      "Try a consent-based, optional five-step demonstration report. No report is sent or reviewed.",
    ),
  component: ReportPage,
});
