import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ownedConsumablesQuery } from "@/lib/consumables-data";

/** Döyüşdə istifadə olunan can məcunları: yalnız ikon, toxunanda can artır və məcun silinir. */
export function BattlePotions({ userId, hp, max, onUsed }: { userId: string; hp: number; max: number; onUsed: () => Promise<unknown> | void }) {
  const { data = [] } = useQuery(ownedConsumablesQuery(userId));
  const cache = useQueryClient(); const [busy, setBusy] = useState(false);
  const groups = new Map<string, { ids: string[]; icon: string; name: string; pct: number }>();
  for (const c of data) if (c.item?.potion_stat === "heal") { const g = groups.get(c.consumable_id) ?? { ids: [], icon: c.item.icon_url, name: c.item.name, pct: Number(c.item.boost_pct) }; g.ids.push(c.id); groups.set(c.consumable_id, g); }
  if (!groups.size) return null;
  async function use(id: string) {
    if (busy) return; setBusy(true);
    try { const { error } = await supabase.rpc("use_battle_potion", { _id: id }); if (!error) await Promise.all([onUsed(), cache.invalidateQueries({ queryKey: ["consumables-owned", userId] })]); }
    finally { setBusy(false); }
  }
  return <div className="battle-potions">{[...groups.values()].map(g => <button key={g.ids[0]} type="button" className="battle-potion" disabled={busy || max - hp < Math.ceil(max * g.pct / 100)} title={g.name} onClick={() => use(g.ids[0]!)}><img src={g.icon} alt={g.name} width={40} height={40} />{g.ids.length > 1 && <span>x{g.ids.length}</span>}</button>)}</div>;
}
