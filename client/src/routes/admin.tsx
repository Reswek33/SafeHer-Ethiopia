import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/features/safeher/portal-pages";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/admin")({
  head: () =>
    pageHead(
      "Provider Administration",
      "Manage fictional organizations and demo verification separately from confidential reporting.",
    ),
  component: AdminPage,
});
