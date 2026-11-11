import { z } from "zod";
export const clanCost = 500;
export const clanInitialCapacity = 6;
export const clanMaxCapacity = 20;
export const clanPlaceCost = 20;
export const clanCreateSchema = z.object({ name: z.string().trim().min(5).max(20), about: z.string().trim().max(500) });
export const clanActionSchema = z.object({ clan: z.string().uuid(), action: z.enum(["apply", "cancel", "accept", "reject", "kick", "leave", "deposit", "rank", "expand", "limit", "about", "emblem", "delete"]), target: z.string().uuid().optional(), amount: z.number().int().min(1).max(2147483647).optional(), text: z.string().max(500).optional() });
export const emblemSchema = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(60), image_url: z.string().max(550000).regex(/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/), active: z.boolean().default(true) });
export function expansionCost(capacity: number, places: number) { return Number.isInteger(places) && places > 0 && capacity >= clanInitialCapacity && capacity + places <= clanMaxCapacity ? places * clanPlaceCost : null; }