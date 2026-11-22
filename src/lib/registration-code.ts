import { z } from "zod";

export const registrationCodeInput = z.object({
  deviceId: z.string().uuid(),
  challengeId: z.string().uuid(),
  code: z.string().regex(/^\d{4}$/, "Kodu 4 rəqəmlə daxil edin."),
});

export function matchesRegistrationCode(input: string, expected: string): boolean {
  return /^\d{4}$/.test(input) && input === expected;
}