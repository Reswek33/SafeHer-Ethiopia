import { createFileRoute } from "@tanstack/react-router";
import { OrganizationDashboardPage } from "@/features/safeher/portal-pages";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/organization/dashboard")({
  head: () =>
    pageHead(
      "Organization Dashboard",
      "Manage fictional service referrals and sample service availability. No confidential reports are accessible.",
    ),
  component: OrganizationDashboardPage,
});
