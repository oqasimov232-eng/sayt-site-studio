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

// Finds fighter names at the start of a sentence or right after ", " so logs can draw them like the online list.
export function battleNameParts(text: string, logins: readonly string[]): { text: string; login?: string }[] {
  const names = [...new Set(logins)].filter(Boolean).sort((a, b) => b.length - a.length);
  const out: { text: string; login?: string }[] = []; let plain = "";
  for (let i = 0; i < text.length;) {
    const name = i === 0 || text.slice(i - 2, i) === ", " ? names.find(n => text.startsWith(n, i) && (i + n.length === text.length || text.charAt(i + n.length) === " ")) : undefined;
    if (name) { if (plain) out.push({ text: plain }); plain = ""; out.push({ text: name, login: name }); i += name.length; }
    else { plain += text.charAt(i); i++; }
  }
  if (plain) out.push({ text: plain });
  return out;
}
