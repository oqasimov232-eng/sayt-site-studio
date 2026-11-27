import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { rarityClass, rarityText } from "@/lib/items-data";
import { Button } from "./ui/button";
import { RarityIcon } from "@/components/rarity-icon";

export const transfersQuery = (uid: string) => queryOptions({
  queryKey: ["item-transfers", uid],
  queryFn: async () => {
    await supabase.rpc("item_transfer_action", { _action: "refresh" });
    const { data, error } = await supabase.from("item_transfers").select("*, sender:profiles!item_transfers_sender_id_fkey(login), recipient:profiles!item_transfers_recipient_id_fkey(login)").eq("status", "pending").or(`sender_id.eq.${uid},recipient_id.eq.${uid}`).order("created_at");
    if (error) throw error;
    return data ?? [];
  },
});

function Left({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return <>{Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000))}</>;
}

export function ItemTransfers({ userId }: { userId: string }) {
  const { data = [] } = useQuery(transfersQuery(userId));
  const cache = useQueryClient(); const [busy, setBusy] = useState(""); const [err, setErr] = useState("");
  if (!data.length && !err) return null;
  async function act(action: string, id: string) {
    if (busy) return; setBusy(id); setErr("");
    const { error } = await supabase.rpc("item_transfer_action", { _action: action, _id: id });
    if (error) setErr(error.message);
    await Promise.all([cache.invalidateQueries({ queryKey: ["item-transfers", userId] }), cache.invalidateQueries({ queryKey: ["owned", userId] }), cache.invalidateQueries({ queryKey: ["profile", userId] }), cache.invalidateQueries({ queryKey: ["consumables-owned", userId] })]);
    setBusy("");
  }
  const refresh = () => cache.invalidateQueries({ queryKey: ["item-transfers", userId] });
  return <div className="item-transfer-box">
    {err && <div role="alert" className="game-flash">{err}</div>}
    {data.map((t) => { const mine = t.sender_id === userId; const icon = t.kind === "stone" ? <img src={t.icon_url} alt="" width={40} height={40} /> : <span className={`rarity-frame ${rarityClass(t.rarity)}`}><RarityIcon src={t.icon_url} rarity={t.rarity} alt="" /></span>;
      return <div key={t.id} className="item-transfer">
        <div className="item-transfer-head">{icon}<span className={rarityText(t.rarity)}>{t.name}{t.kind === "stone" && ` (${t.quantity} ədəd)`}</span></div>
        {mine ? <>
          <div>Qarşı tərəfin {t.price > 0 ? "təklifinizi" : "hədiyyənizi"} qəbul etməsini gözləyin (<Left until={t.expires_at} /> san)</div>
          <Button variant="ghost" type="button" className="game-text-link item-transfer-link" onClick={refresh}>Səhifəni yenilə</Button>
          <Button variant="ghost" type="button" disabled={busy === t.id} className="game-text-link item-transfer-link" onClick={() => act("cancel", t.id)}>Əməliyyatdan imtina et</Button>
        </> : <>
          <div>{t.sender?.login} {t.price > 0 ? <>sizə {t.price} qızıla {t.kind === "stone" ? (/m[eə]cun/i.test(t.name) ? "məcun" : "almaz") : "eşya"} təklif edir</> : `sizə ${t.kind === "stone" ? (/m[eə]cun/i.test(t.name) ? "məcun" : "almaz") : "eşya"} hədiyyə etdi`} (<Left until={t.expires_at} /> san)</div>
          {t.bound && !t.sender_paid && <div>Eşya məxsusdur: qəbul etdikdə məxsusluğu silmək üçün 10 Brilliant çıxılacaq.</div>}
          <Button variant="ghost" type="button" disabled={busy === t.id} className="game-text-link item-transfer-link" onClick={() => act("accept", t.id)}>Qəbul et</Button>
          <Button variant="ghost" type="button" disabled={busy === t.id} className="game-text-link item-transfer-link" onClick={() => act("decline", t.id)}>İmtina et</Button>
        </>}
      </div>; })}
  </div>;
}
