import { createFileRoute } from "@tanstack/react-router";
import { ContactPage } from "@/features/safeher/content-pages";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/contact")({
  head: () =>
    pageHead(
      "Contact",
      "Contact limitations and independently verified support options for SafeHer Ethiopia.",
    ),
  component: ContactPage,
});
