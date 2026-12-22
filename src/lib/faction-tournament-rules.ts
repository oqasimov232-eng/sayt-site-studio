export const FACTION_TICKET_PRICE = 20000;
export function factionCanBuy(level: number, side: string, gold: number, ticket: boolean, activeSeconds: number, salesOpen = true) {
  return salesOpen && level >= 3 && (side === "insan" || side === "vampir") && gold >= FACTION_TICKET_PRICE && !ticket && activeSeconds >= 3600;
}
export function factionEntryOpen(now: string, event: string, until: string) {
  return Date.parse(now) >= Date.parse(event) && Date.parse(now) < Date.parse(until);
}