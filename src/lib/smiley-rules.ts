import { z } from "zod";

export const smileyCategories = ["Emosiyalar", "Gülmek", "FB smile", "Eseb", "Kefsiz", "Sevgi,ürekler", "Yuxu", "Öpüş", "Qarışıq"] as const;
export const smileySchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(1).max(60).regex(/^\S+$/, "Kodda boşluq olmamalıdır"),
  category: z.string().trim().min(1).max(60),
  image_url: z.string().max(550000).regex(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/, "Smaylik şəkli seçin"),
});
export type Smiley = { id: string; code: string; category: string; image_url: string };
export type SmileyPart = { text: string; smiley?: Smiley };

/** Literal, case-sensitive matching; longest code wins, with no HTML interpretation. */
export function splitSmileys(text: string, smileys: Smiley[]): SmileyPart[] {
  const codes = [...smileys].filter(s => s.code.length > 0).sort((a, b) => b.code.length - a.code.length);
  const parts: SmileyPart[] = [];
  let start = 0;
  let index = 0;
  while (index < text.length) {
    const found = codes.find(s => text.startsWith(s.code, index));
    if (!found) { index++; continue; }
    if (index > start) parts.push({ text: text.slice(start, index) });
    parts.push({ text: found.code, smiley: found });
    index += found.code.length;
    start = index;
  }
  if (start < text.length) parts.push({ text: text.slice(start) });
  return parts;
}
export function categoryCounts(smileys: Smiley[]) {
  const names = [...smileyCategories, ...new Set(smileys.map(s => s.category))];
  return [...new Set(names)].map(name => ({ name, count: smileys.filter(s => s.category === name).length }));
}