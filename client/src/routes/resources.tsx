import { createFileRoute } from "@tanstack/react-router";
import { ResourcesPage } from "@/features/safeher/content-pages";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/resources")({
  head: () =>
    pageHead(
      "Safety Resources",
      "Respectful general information about gender-based violence, rights and digital safety.",
    ),
  component: ResourcesPage,
});
