import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/features/safeher/content-pages";
import { pageHead } from "@/features/safeher/shared";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Your Safety Matters",
      "SafeHer Ethiopia helps women explore confidential support, reporting and service options. A clearly labeled demonstration.",
    ),
  component: HomePage,
});
