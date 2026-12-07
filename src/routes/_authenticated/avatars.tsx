import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { ListPager, PAGE_SIZE, pageSlice } from "@/components/list-pager";
import { profileQuery, gameHead } from "@/lib/game-data";
import { avatarsQuery, visualProductsQuery } from "@/lib/visual-products-data";
import { supabase } from "@/integrations/supabase/client";
export const Route = createFileRoute("/_authenticated/avatars")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(visualProductsQuery), context.queryClient.ensureQueryData(avatarsQuery)]); }, head: () => gameHead("Avatar al", "CLAN.AZ döyüşçü avatarını alın və ya aktiv avatarı ləğv edin."), component: Avatars });
function Avatars() {
  const { user } = Route.useRouteContext(); const { data: p } = useSuspenseQuery(profileQuery(user.id)); const { data: all } = useSuspenseQuery(visualProductsQuery); const { data: owned } = useSuspenseQuery(avatarsQuery); const active = owned.find(a => a.user_id === user.id); const avatars = all.filter(a => a.kind === "avatar" && a.in_shop); const cache = useQueryClient(); const vip = !!(p as { vip_until?: string | null }).vip_until && new Date((p as { vip_until?: string }).vip_until!) > new Date(); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const [page, setPage] = useState(0);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(avatars.length / PAGE_SIZE) - 1));
  async function action(id?: string) { if (busy) return; setBusy(true); try { const { error } = id ? await supabase.rpc("buy_avatar", { _avatar_id: id }) : await supabase.rpc("remove_avatar"); if (error) throw new Error(error.message); setMessage(id ? "Avatar alındı." : "Avatar ləğv olundu."); } catch (err) { setMessage(err instanceof Error ? err.message : "Əməliyyat baş tutmadı"); } finally { await Promise.all([cache.invalidateQueries({ queryKey: ["player-avatars"] }), cache.invalidateQueries({ queryKey: ["profile", user.id] })]); setBusy(false); } }
  return <GameShell userId={user.id}><div className="shop-service-content">
    {active && <div className="visual-product-row"><img className="visual-product-image avatar-catalog-image" src={active.image_url} alt="Aktiv avatar" /><div>Sizin hal hazır ki avatarınız<div><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => action()}>Legv et</Button></div></div></div>}
    {active && <div className="wap-divider" />}
    <div className="wap-title avatar-service-title">Avatarlar [{avatars.length}]</div>
    {pageSlice(avatars, currentPage).map(a => { const count = owned.filter(o => o.product_id === a.id).length; return <div className="visual-product-row" key={a.id}><img className="visual-product-image avatar-catalog-image" src={a.image_url} alt="Avatar" /><div><div>{count ? `${count} nefer istifade edir` : "İstifade eden yoxdur"}</div><div>Qiymet {vip ? 0 : a.price_brilliant} brilliant</div><Button variant="ghost" className="game-text-link" disabled={busy || active?.product_id === a.id || (!vip && p.brilliant < a.price_brilliant)} onClick={() => action(a.id)}>Satın al</Button></div></div>; })}
    <ListPager total={avatars.length} page={currentPage} onPage={setPage} />
    {message && <p role="status" className="game-flash">{message}</p>}
    <div className="game-row"><Link to="/shop">Merkez dükan</Link></div>
  </div></GameShell>;
}