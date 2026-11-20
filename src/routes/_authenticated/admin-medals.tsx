import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { isAdminQuery } from "@/lib/items-data";
import { medalCatalogQuery, allAwardedMedalsQuery } from "@/lib/medals-data";
import { medalSchema } from "@/lib/medal-rules";
import { saveMedal, deleteMedal, awardMedal, revokeMedal } from "@/lib/medals.functions";

export const Route = createFileRoute("/_authenticated/admin-medals")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id)), context.queryClient.ensureQueryData(medalCatalogQuery), context.queryClient.ensureQueryData(allAwardedMedalsQuery)]); },
  head: () => gameHead("Medal əlavə et", "CLAN.AZ administrator medalları idarə edir və döyüşçülərə verir."), component: AdminMedals,
});
function AdminMedals() {
  const { user } = Route.useRouteContext(); const { data: admin } = useSuspenseQuery(isAdminQuery(user.id));
  return <GameShell userId={user.id}>{admin ? <MedalPanel /> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}</GameShell>;
}
function MedalPanel() {
  const { data: catalog } = useSuspenseQuery(medalCatalogQuery); const { data: awarded } = useSuspenseQuery(allAwardedMedalsQuery);
  const cache = useQueryClient(); const save = useServerFn(saveMedal); const remove = useServerFn(deleteMedal); const award = useServerFn(awardMedal); const revoke = useServerFn(revokeMedal);
  const [name, setName] = useState(""); const [reason, setReason] = useState(""); const [order, setOrder] = useState(0); const [image, setImage] = useState(""); const [editing, setEditing] = useState<string>(); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const [fileKey, setFileKey] = useState(0);
  const [awardMedalId, setAwardMedalId] = useState(""); const [nickname, setNickname] = useState("");
  const reset = () => { setName(""); setReason(""); setOrder(0); setImage(""); setEditing(undefined); setFileKey(k => k + 1); };
  const readImage = (file?: File) => {
    if (!file) return;
    if (file.size > 400000 || !/^image\/(png|jpeg|gif|webp)$/.test(file.type)) { setMessage("PNG, GIF, JPG və ya WebP seçin (maksimum 400KB)."); return; }
    const reader = new FileReader(); reader.onload = () => { setImage(String(reader.result)); setMessage(""); }; reader.onerror = () => setMessage("Şəkil oxunmadı"); reader.readAsDataURL(file);
  };
  const refresh = async () => { await Promise.all([cache.invalidateQueries({ queryKey: ["medal-catalog"] }), cache.invalidateQueries({ queryKey: ["medal-awards-all"] }), cache.invalidateQueries({ queryKey: ["player-medals"] })]); };
  return <>
    <div className="wap-title">{editing ? "Medalı redaktə et" : "Medal əlavə et"}</div>
    <form className="game-inset game-admin-form" onSubmit={async e => {
      e.preventDefault(); setMessage(""); const parsed = medalSchema.safeParse({ id: editing, name, reason, image_url: image, sort_order: order });
      if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Məlumatları yoxlayın"); return; }
      setBusy(true); try { await save({ data: parsed.data }); await refresh(); reset(); setMessage("Medal yadda saxlanıldı"); } catch (err) { setMessage(err instanceof Error ? err.message : "Yadda saxlanılmadı"); } finally { setBusy(false); }
    }}>
      <label>Medal şəkli<input key={fileKey} type="file" accept="image/png,image/gif,image/jpeg,image/webp" onChange={e => readImage(e.target.files?.[0])} /></label>
      {image && <div className="smiley-row"><img src={image} alt={name || "Medal"} /><span>{name}</span></div>}
      <label>Medalın adı<input required maxLength={60} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Verilmə səbəbi<input required maxLength={300} value={reason} onChange={e => setReason(e.target.value)} placeholder="Məs: 2.000.000-dən çox təcrübə yığdığına görə" /></label>
      <label>Sıra nömrəsi<input type="number" min={0} max={999} value={order} onChange={e => setOrder(Number(e.target.value))} /></label>
      <Button variant="wap" type="submit" disabled={busy || !image}>{busy ? "Gözləyin..." : "Yadda saxla"}</Button>
      {editing && <Button variant="ghost" className="game-text-link" type="button" onClick={reset}>Ləğv et</Button>}
      {message && <p className="wap-error" role="status">{message}</p>}
    </form>
    {catalog.map(m => <div className="smiley-row" key={m.id}><img src={m.image_url} alt={m.name} /><div><b>{m.name}</b> — {m.reason}<div><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => { setEditing(m.id); setName(m.name); setReason(m.reason); setOrder(m.sort_order); setImage(m.image_url); setMessage(""); window.scrollTo(0, 0); }}>Redaktə et</Button> | <Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm("Medal silinsin? Verilmiş medallar da silinəcək.")) return; setBusy(true); try { await remove({ data: { id: m.id } }); await refresh(); if (editing === m.id) reset(); setMessage("Medal silindi"); } catch (err) { setMessage(err instanceof Error ? err.message : "Silinmədi"); } finally { setBusy(false); } }}>Sil</Button></div></div></div>)}
    <div className="wap-title">Döyüşçüyə medal ver</div>
    <form className="game-inset game-admin-form" onSubmit={async e => {
      e.preventDefault(); setMessage(""); if (!awardMedalId) { setMessage("Medal seçin"); return; }
      setBusy(true); try { await award({ data: { medal_id: awardMedalId, nickname } }); await refresh(); setNickname(""); setMessage("Medal verildi"); } catch (err) { setMessage(err instanceof Error ? err.message : "Medal verilmədi"); } finally { setBusy(false); }
    }}>
      <label>Medal<select required value={awardMedalId} onChange={e => setAwardMedalId(e.target.value)}><option value="">Seçin...</option>{catalog.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      <label>Döyüşçünün ləqəbi<input required maxLength={60} value={nickname} onChange={e => setNickname(e.target.value)} /></label>
      <Button variant="wap" type="submit" disabled={busy}>{busy ? "Gözləyin..." : "Medal ver"}</Button>
    </form>
    {awarded.length > 0 && <div className="wap-title">Verilmiş medallar</div>}
    {awarded.map(a => <div className="smiley-row" key={a.id}>{a.game_medals && <img src={a.game_medals.image_url} alt={a.game_medals.name} />}<div><b>{a.game_medals?.name}</b> → {a.profiles?.login} [{a.profiles?.level}]<div><Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm("Medal geri alınsın?")) return; setBusy(true); try { await revoke({ data: { id: a.id } }); await refresh(); setMessage("Medal geri alındı"); } catch (err) { setMessage(err instanceof Error ? err.message : "Geri alınmadı"); } finally { setBusy(false); } }}>Geri al</Button></div></div></div>)}
    <div className="game-row"><Link to="/admin">Admin panel</Link></div>
  </>;
}
