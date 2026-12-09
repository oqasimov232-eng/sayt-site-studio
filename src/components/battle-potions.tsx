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
  return <div className="battle-potions-text mt-4">{[...groups.values()].map(g => { const id = g.ids[0]; if (!id) return null; const ok = !busy && max - hp >= Math.ceil(max * g.pct / 100); return <div key={id}>{ok ? <a href="#" onClick={e => { e.preventDefault(); void use(id); }}>{g.name} x{g.ids.length}</a> : <span>{g.name} x{g.ids.length}</span>}</div>; })}</div>;
}
