import { createFileRoute } from "@tanstack/react-router";
import { HelpPage } from "@/features/safeher/content-pages";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/help")({
  head: () =>
    pageHead(
      "Get Help",
      "Explore support options at your own pace. SafeHer Ethiopia is a demonstration, not an emergency service.",
    ),
  component: HelpPage,
});
