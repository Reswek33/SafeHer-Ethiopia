import { createFileRoute } from "@tanstack/react-router";
import { AboutPage } from "@/features/safeher/content-pages";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/about")({
  head: () =>
    pageHead(
      "About SafeHer",
      "A survivor-centred social-impact project for the Biruh-Enat Women’s Tech Innovation Hackathon 2026.",
    ),
  component: AboutPage,
});
