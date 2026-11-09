import { z } from "zod";

export const energyPackages = [{ amount: 25, cost: 7 }, { amount: 50, cost: 15 }] as const;
export function energyPurchaseError(energy: number, brilliant: number, amount: number) {
  const pack = energyPackages.find(p => p.amount === amount);
  if (!pack) return "Enerji paketini seçin";
  if (energy > 10) return "Sizin 10-dan çox enerjiniz var.";
  return brilliant < pack.cost ? "Brilliant kifayət etmir" : null;
}
export const visualProductSchema = z.object({
  id: z.string().uuid().optional(), kind: z.enum(["gift", "avatar"]),
  image_url: z.string().max(550000).regex(/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/, "Şəkil seçin"),
  price_brilliant: z.number().int().min(1, "Qiymət ən azı 1 Brilliant olmalıdır").max(100000000),
  in_shop: z.boolean(),
});
export const giftSendSchema = z.object({ gift_id: z.string().uuid(), target_login: z.string().trim().min(1, "Ləqəb yazın").max(15), note: z.string().trim().max(1000) });