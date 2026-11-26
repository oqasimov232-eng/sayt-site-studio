import { z } from "zod";

export const chatItemInput = z.object({ messages: z.array(z.string().uuid()).max(15), detail: z.number().int().min(1).max(999999999999999).optional() });
export const chatItemSchema = z.object({
  message_id: z.string(), no: z.string(), kind: z.enum(["item", "stone", "potion"]), name: z.string(), rarity: z.string(),
  detail: z.object({ icon_url: z.string(), lines: z.array(z.object({ label: z.string(), value: z.string(), player_id: z.string().uuid().nullish() })) }).nullable(),
});
export type ChatItem = z.infer<typeof chatItemSchema>;
export const isSharedItemPath = (path: string) => /^\/shared-item\/[0-9]{1,15}$/.test(path);
export function splitItemCodes(text: string): { text: string; no?: string }[] {
  const parts: { text: string; no?: string }[] = [];
  let start = 0;
  for (const match of text.matchAll(/\[([0-9]{1,15})\]/g)) {
    const digits = match[1];
    if (!digits) continue;
    if (match.index > start) parts.push({ text: text.slice(start, match.index) });
    parts.push({ text: match[0], no: String(Number(digits)) });
    start = match.index + match[0].length;
  }
  if (start < text.length) parts.push({ text: text.slice(start) });
  return parts;
}