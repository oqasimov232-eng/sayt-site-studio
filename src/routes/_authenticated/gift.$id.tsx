import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { profileQuery, gameHead } from "@/lib/game-data";
import { visualProductsQuery } from "@/lib/visual-products-data";
import { sendGift } from "@/lib/visual-products.functions";
import { giftSendSchema } from "@/lib/visual-product-rules";
export const Route = createFileRoute("/_authenticated/gift/$id")({
  staticData: { sitemap: false }, validateSearch: (s: Record<string, unknown>): { to?: string } => typeof s["to"] === "string" ? { to: s["to"].slice(0, 15) } : {}, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(visualProductsQuery)]); }, head: () => gameHead("Hədiyyə göndər", "CLAN.AZ oyunçuya ürək sözü ilə hədiyyə göndərin."), component: Gift });
function Gift() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams(); const { to } = Route.useSearch(); const { data } = useSuspenseQuery(visualProductsQuery); const { data: p } = useSuspenseQuery(profileQuery(user.id)); const gift = data.find(g => g.id === id && g.kind === "gift" && g.in_shop);
  const send = useServerFn(sendGift); const cache = useQueryClient(); const [login, setLogin] = useState(to ?? ""); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  return <GameShell userId={user.id}><div className="shop-service-content">{gift ? <>
    <div className="visual-product-row"><img className="visual-product-image" src={gift.image_url} alt="Hədiyyə" /><span>Qiymet: {gift.price_brilliant} brilliant</span></div>
    <form className="gift-send-form" onSubmit={async e => { e.preventDefault(); if (busy) return; const parsed = giftSendSchema.safeParse({ gift_id: id, target_login: login, note }); if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Məlumatları yoxlayın"); return; } if (parsed.data.target_login.toLowerCase() === p.login.toLowerCase()) { setMessage("Özünüzə hədiyyə verə bilməzsiniz"); return; } setBusy(true); try { await send({ data: parsed.data }); await Promise.all([cache.invalidateQueries({ queryKey: ["profile", user.id] }), cache.invalidateQueries({ queryKey: ["sysmsg", user.id] }), cache.invalidateQueries({ queryKey: ["gifts"] })]); setNote(""); setMessage(`Siz ${login} adlı oyunçuya hədiyyə verdiniz.`); } catch (err) { setMessage(err instanceof Error ? err.message : "Göndərilmədi"); } finally { setBusy(false); } }}>
      <label>Hediyye göndereceyiniz Legeb.<input required maxLength={15} value={login} onChange={e => setLogin(e.target.value)} /></label>
      <label>Ürek sözünüz.<textarea maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
      <Button variant="wap" type="submit" disabled={busy || p.brilliant < gift.price_brilliant}>{busy ? "Gözləyin…" : "OK"}</Button>
      {p.brilliant < gift.price_brilliant && <p className="wap-error">Brilliant kifayət etmir.</p>}
    </form></> : <p className="game-flash">Hədiyyə satışda deyil.</p>}
    {message && <p role="status" className="game-flash">{message}</p>}
    <div className="game-row"><Link to="/gifts" search={{ to: login }}>Hediyye seç</Link></div>
  </div></GameShell>;
}