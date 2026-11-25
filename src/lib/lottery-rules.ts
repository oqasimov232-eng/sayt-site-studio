export const LOTTERY_PRICE = 20_000;
export const LOTTERY_LIMIT = 5;
export function lotteryFee(people: number) { return people < 2 ? 0 : people === 2 ? 20 : people === 3 ? 35 : 50; }
export function lotteryPrize(fund: number, people: number) { return people < 2 ? 0 : Math.floor(fund * (100 - lotteryFee(people)) / 100); }
export function lotteryChance(tickets: number, total: number) { return total > 0 ? tickets * 100 / total : 0; }
export function lotteryRemaining(owned: number) { return Math.max(0, LOTTERY_LIMIT - owned); }