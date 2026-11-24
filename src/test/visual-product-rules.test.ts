import { describe, expect, it } from "vitest";
import { energyPackages, energyPurchaseError, visualProductSchema, giftSendSchema } from "@/lib/visual-product-rules";
import { avatarImageSize, avatarUploadLimit } from "@/lib/avatar-image";
describe("energy purchases", () => {
  it("allows energy 10 but rejects 11", () => { expect(energyPurchaseError(10, 15, 50)).toBeNull(); expect(energyPurchaseError(11, 15, 50)).not.toBeNull(); });
  it("requires 7 Brilliant for 25 energy", () => { expect(energyPackages[0]).toEqual({ amount: 25, cost: 7 }); expect(energyPurchaseError(0, 6, 25)).not.toBeNull(); expect(energyPurchaseError(0, 7, 25)).toBeNull(); });
  it("requires 15 Brilliant for 50 energy", () => { expect(energyPackages[1]).toEqual({ amount: 50, cost: 15 }); expect(energyPurchaseError(0, 14, 50)).not.toBeNull(); expect(energyPurchaseError(0, 15, 50)).toBeNull(); });
  it("cannot buy without Brilliant", () => { expect(energyPurchaseError(0, 0, 25)).not.toBeNull(); expect(energyPurchaseError(0, 0, 50)).not.toBeNull(); });
});
describe("catalog and gift validation", () => {
  it("retains the requested 30 Brilliant avatar price", () => {
    expect(visualProductSchema.parse({ kind: "avatar", image_url: "data:image/webp;base64,YQ==", price_brilliant: 30, in_shop: true }).price_brilliant).toBe(30);
  });
  it("accepts the large Titan source within the avatar upload bound", () => {
    expect(avatarUploadLimit).toBe(10_000_000);
    expect(2_400_000 < avatarUploadLimit).toBe(true);
    expect(avatarImageSize(768, 1536)).toEqual({ width: 400, height: 800 });
    expect(avatarImageSize(100, 200)).toEqual({ width: 100, height: 200 });
  });
  it("uses the administrator's positive Brilliant price", () => { const row = { kind: "gift", image_url: "data:image/png;base64,YQ==", price_brilliant: 30, in_shop: true }; expect(visualProductSchema.parse(row).price_brilliant).toBe(30); expect(visualProductSchema.safeParse({ ...row, price_brilliant: -1 }).success).toBe(false); });
  it("requires a gift recipient nickname and retains the personal note", () => { const row = { gift_id: "00000000-0000-4000-8000-000000000001", target_login: "Boss", note: "Ürək sözüm" }; expect(giftSendSchema.parse(row).note).toBe("Ürək sözüm"); expect(giftSendSchema.safeParse({ ...row, target_login: "" }).success).toBe(false); });
});