export function battleHealth(current: number, maximum: number) {
  const max = Math.max(0, maximum);
  const remaining = Math.min(max, Math.max(0, current));
  return { remaining, maximum: max, percent: max > 0 ? remaining / max * 100 : 0 };
}

export function finalStrike(line: string | undefined, player: boolean) {
  const hit = line?.match(/ vurdu (Başa|Sinəyə|Gövdəyə|Ayağa)(?: (\d+)(\(krit\))?)?/);
  if (!hit?.[1]) return "";
  const who = player ? "Siz" : "Rəqib";
  const zone = hit[1].toLocaleLowerCase("az");
  if (hit[2]) return `${who} ${hit[2]} zərbə ${player ? "vurdunuz" : "vurdu"} ${zone}${hit[3] ? " (krit)" : ""}.`;
  return `${who} ${zone} ${player ? "vurdunuz" : "vurdu"}, ${line?.endsWith("yayındı") ? "zərbədən yayınıldı" : "zərbə dəf edildi"}.`;
}

export function battleDropNotice(note: string | null) {
  return note?.startsWith("Çanta dolu") ? "Çantanız doludur." : note;
}