import { createFileRoute } from "@tanstack/react-router";
import { OrganizationLoginPage } from "@/features/safeher/portal-pages";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/organization/login")({
  head: () =>
    pageHead(
      "Organization Demo Access",
      "Choose a fictional provider to enter the open demonstration organization portal.",
    ),
  component: OrganizationLoginPage,
});
