import { createFileRoute } from "@tanstack/react-router";
import { PrivacyPage } from "@/features/safeher/content-pages";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/privacy")({
  head: () =>
    pageHead(
      "Privacy and Safety",
      "Understand SafeHer Ethiopia’s demonstration privacy practices and the limits of Quick Exit.",
    ),
  component: PrivacyPage,
});
