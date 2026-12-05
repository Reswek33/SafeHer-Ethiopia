import { createFileRoute } from "@tanstack/react-router";
import { AssistantPage } from "@/features/safeher/assistant-page";
import { pageHead } from "@/features/safeher/shared";
export const Route = createFileRoute("/assistant")({
  head: () =>
    pageHead(
      "Support Assistant",
      "Explore empathetic, curated guidance in English, Amharic and Afaan Oromoo.",
    ),
  component: AssistantPage,
});
