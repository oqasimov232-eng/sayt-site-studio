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

type CodeNode = { children: Map<string, CodeNode>; smiley?: Smiley };
const codeIndexes = new WeakMap<readonly Smiley[], CodeNode>();
function codeIndex(smileys: readonly Smiley[]) {
  const cached = codeIndexes.get(smileys);
  if (cached) return cached;
  const root: CodeNode = { children: new Map() };
  for (const smiley of smileys) {
    if (!smiley.code) continue;
    let node = root;
    for (let i = 0; i < smiley.code.length; i++) {
      const char = smiley.code.charAt(i);
      let next = node.children.get(char);
      if (!next) { next = { children: new Map() }; node.children.set(char, next); }
      node = next;
    }
    node.smiley ??= smiley;
  }
  codeIndexes.set(smileys, root);
  return root;
}

/** Cached literal-code index; longest code wins without scanning the whole catalog per character. */
export function splitSmileys(text: string, smileys: readonly Smiley[]): SmileyPart[] {
  if (!text) return [];
  if (!smileys.length) return [{ text }];
  const root = codeIndex(smileys);
  const parts: SmileyPart[] = [];
  let start = 0;
  let index = 0;
  while (index < text.length) {
    let node = root;
    let found: Smiley | undefined;
    for (let cursor = index; cursor < text.length; cursor++) {
      const next = node.children.get(text.charAt(cursor));
      if (!next) break;
      node = next;
      if (node.smiley) found = node.smiley;
    }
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