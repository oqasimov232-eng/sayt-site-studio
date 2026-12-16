export const ZOMBIE_JOIN_SECONDS = 180;
export const ZOMBIE_HIT_SECONDS = 180;
export const ZOMBIE_WIN_POINTS = 130;
export const zombieBoxes = [
  { number: 1, cost: 3000, kind: "item", percent: null, reward: "Səviyyənizə uyğun əşya" },
  { number: 2, cost: 5000, kind: "item", percent: null, reward: "Səviyyənizə uyğun əşya" },
  { number: 3, cost: 10000, kind: "item", percent: null, reward: "Səviyyənizə uyğun əşya" },
  { number: 4, cost: 50000, kind: "item", percent: null, reward: "10% şansla xüsusi güclü əşya, əks halda adi yaşıl əşya" },
  { number: 5, cost: 70000, kind: "black-stone", percent: null, reward: "Qara Almaz" },
] as const;
export const zombieDifficulties = [{ value: "weak", label: "Zeif" }, { value: "simple", label: "Normal" }, { value: "strong", label: "Çetin" }] as const;
export function zombieSeconds(deadline: string | null, now = Date.now()) {
  return deadline ? Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000)) : 0;
}
export function zombieCanBuy(points: number, number: number) {
  const box = zombieBoxes.find(b => b.number === number);
  return !!box && points >= box.cost;
}