import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const loginSchema = z.object({
  email,
  // Length-limited only: never reveal password rules on login, and bound hashing work.
  password: z.string().min(1).max(256),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(256),
    newPassword: z
      .string()
      .min(12, "Use at least 12 characters.")
      .max(128, "Use at most 128 characters."),
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    path: ["newPassword"],
    message: "The new password must be different from the current one.",
  });

export type LoginBody = z.infer<typeof loginSchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordSchema>;
