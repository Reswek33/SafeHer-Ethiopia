import { z } from "zod";

export const aiChatSchema = z.object({
  message: z.string().trim().min(1, "Please write a message.").max(1200, "Message is too long."),
  language: z.enum(["en", "am", "om"]).optional().default("en"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().trim().min(1).max(1200),
      }),
    )
    .max(10)
    .optional()
    .default([]),
});

export type AiChatBody = z.infer<typeof aiChatSchema>;
