import { z } from "zod";

export const medalImageRegex = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
export const medalAssetRegex = /^\/__l5e\/assets-v1\/[0-9a-f-]{36}\/medal-[0-9]+\.gif$/;

export const medalSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Medalın adını yazın").max(60, "Ad çox uzundur"),
  reason: z.string().trim().min(1, "Verilmə səbəbini yazın").max(300, "Səbəb çox uzundur"),
  image_url: z.string().max(550000, "Şəkil çox böyükdür").refine(value => medalImageRegex.test(value) || medalAssetRegex.test(value), "PNG, GIF, JPG və ya WebP şəkli seçin"),
  sort_order: z.number().int().min(0).max(999),
});

export const awardMedalSchema = z.object({
  medal_id: z.string().uuid(),
  nickname: z.string().trim().min(1, "Döyüşçünün ləqəbini yazın").max(60),
});
