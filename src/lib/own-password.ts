import { z } from "zod";
// Simple passwords are allowed on purpose; only the length limits shared with registration apply.
export const ownPasswordInput = z.object({ password: z.string().min(6).max(20) });
