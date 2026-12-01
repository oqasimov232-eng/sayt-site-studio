// Splits a combat log sentence into styled parts; unknown sentences stay plain.
export type BattleLinePart = { text: string; kind?: "zone" | "damage" | "crit" | "evade" };
const ZONE = "Başa|Sinəyə|Gövdəyə|Ayağa";
const RAW = new RegExp(`^(.* vurdu )(${ZONE})(?: (\\d+)(\\(krit\\))?(, .*)?|(, .* )(zərbəni dəf etdi|yayındı))$`);
const HIT = new RegExp(`^(.* )(\\d+)( \\(krit\\))?( zərbə (?:vurdunuz|vurdu) )(${ZONE})(\\.)$`, "i");
const MISS = new RegExp(`^(.* )(${ZONE})( (?:vurdunuz|vurdu), )(zərbədən yayınıldı|zərbə dəf edildi)(\\.)$`, "i");

export function battleLineParts(line: string): BattleLinePart[] {
  const raw = line.match(RAW);
  if (raw) {
    const parts: BattleLinePart[] = [{ text: raw[1] ?? "" }, { text: raw[2] ?? "", kind: "zone" }];
    if (raw[3]) { parts.push({ text: " " }, raw[4] ? { text: raw[3] + raw[4], kind: "crit" } : { text: raw[3], kind: "damage" }); if (raw[5]) parts.push({ text: raw[5] }); }
    else parts.push({ text: raw[6] ?? "" }, { text: raw[7] ?? "", kind: "evade" });
    return parts;
  }
  const hit = line.match(HIT);
  if (hit) return [{ text: hit[1] ?? "" }, { text: (hit[2] ?? "") + (hit[3] ?? ""), kind: hit[3] ? "crit" : "damage" }, { text: hit[4] ?? "" }, { text: hit[5] ?? "", kind: "zone" }, { text: hit[6] ?? "" }];
  const miss = line.match(MISS);
  if (miss) return [{ text: miss[1] ?? "" }, { text: miss[2] ?? "", kind: "zone" }, { text: miss[3] ?? "" }, { text: miss[4] ?? "", kind: "evade" }, { text: miss[5] ?? "" }];
  return [{ text: line }];
}
