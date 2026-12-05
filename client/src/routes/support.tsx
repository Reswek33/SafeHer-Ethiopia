import { createFileRoute } from "@tanstack/react-router";
import { SupportPage } from "@/features/safeher/support-page";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/support")({
  validateSearch: (search: Record<string, unknown>): { category?: string } =>
    typeof search["category"] === "string" ? { category: search["category"] } : {},
  head: () =>
    pageHead(
      "Find Support",
      "Search clearly fictional healthcare, legal, counselling and protection services and try informed-consent referrals.",
    ),
  component: SupportRoute,
});
function SupportRoute() {
  const { category } = Route.useSearch();
  return <SupportPage key={category ?? "all"} initialCategory={category ?? ""} />;
}
