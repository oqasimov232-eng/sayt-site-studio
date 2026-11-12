// Mob adında "vampir" keçirsə, ad qırmızı (vampir) rəngdə göstərilir.
export function mobNameClass(name: string | null | undefined): string {
  return name && /vampir/i.test(name) ? "game-mob-vampire" : "";
}
