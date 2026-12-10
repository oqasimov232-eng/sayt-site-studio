import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { isAdminQuery } from "@/lib/items-data";
import { smileyCatalogQuery } from "@/lib/smileys-data";
import { categoryCounts, smileyCategories, smileySchema } from "@/lib/smiley-rules";
import { saveSmiley, deleteSmiley } from "@/lib/smileys.functions";

export const Route = createFileRoute("/_authenticated/admin-smileys")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id)), context.queryClient.ensureQueryData(smileyCatalogQuery)]); },
  head: () => gameHead("Smaylik əlavə et", "CLAN.AZ administrator smaylik şəkilləri, kodları və kateqoriyalarını idarə edir."), component: AdminSmileys,
});
function AdminSmileys() {
  const { user } = Route.useRouteContext(); const { data: admin } = useSuspenseQuery(isAdminQuery(user.id));
  return <GameShell userId={user.id}>{admin ? <SmileyForm /> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}</GameShell>;
}
function SmileyForm() {
  const { data } = useSuspenseQuery(smileyCatalogQuery); const cache = useQueryClient(); const save = useServerFn(saveSmiley); const remove = useServerFn(deleteSmiley);
  const [code, setCode] = useState(""); const [category, setCategory] = useState<string>(smileyCategories[0]); const [custom, setCustom] = useState(""); const [image, setImage] = useState(""); const [editing, setEditing] = useState<string>(); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const [fileKey, setFileKey] = useState(0);
  const reset = () => { setCode(""); setImage(""); setEditing(undefined); setFileKey(k => k + 1); };
  const readImage = (file?: File) => {
    if (!file) return;
    if (file.size > 400000 || !/^image\/(png|jpeg|gif|webp)$/.test(file.type)) { setMessage("PNG, GIF, JPG və ya WebP seçin (maksimum 400KB)."); return; }
    const reader = new FileReader(); reader.onload = () => { setImage(String(reader.result)); setMessage(""); }; reader.onerror = () => setMessage("Şəkil oxunmadı"); reader.readAsDataURL(file);
  };
  return <>
    <div className="wap-title">{editing ? "Smayliki redaktə et" : "Smaylik əlavə et"}</div>
    <form className="game-inset game-admin-form" onSubmit={async e => {
      e.preventDefault(); setMessage(""); const parsed = smileySchema.safeParse({ id: editing, code, category: category === "__new__" ? custom : category, image_url: image });
      if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Məlumatları yoxlayın"); return; }
      setBusy(true); try { await save({ data: parsed.data }); await cache.invalidateQueries({ queryKey: ["smileys"] }); reset(); setMessage("Smaylik yadda saxlanıldı"); } catch (err) { setMessage(err instanceof Error ? err.message : "Yadda saxlanılmadı"); } finally { setBusy(false); }
    }}>
      <label>Smaylik şəkli<input key={fileKey} type="file" accept="image/png,image/gif,image/jpeg,image/webp" onChange={e => readImage(e.target.files?.[0])} /></label>
      {image && <div className="smiley-row"><img src={image} alt={code || "Smaylik"} /><span>{code}</span></div>}
      <label>Yazı adı (kodu)<input required maxLength={60} value={code} onChange={e => setCode(e.target.value)} /></label>
      <label>Kateqoriya<select value={category} onChange={e => setCategory(e.target.value)}>{categoryCounts(data).map(c => <option key={c.name} value={c.name}>{c.name}</option>)}<option value="__new__">Yeni kateqoriya</option></select></label>
      {category === "__new__" && <label>Kateqoriya adı<input required maxLength={60} value={custom} onChange={e => setCustom(e.target.value)} /></label>}
      <Button variant="wap" type="submit" disabled={busy || !image}>{busy ? "Gözləyin..." : "Yadda saxla"}</Button>
      {editing && <Button variant="ghost" className="game-text-link" type="button" onClick={reset}>Ləğv et</Button>}
      {message && <p className="wap-error" role="status">{message}</p>}
    </form>
    {data.map(s => <div className="smiley-row" key={s.id}><img src={s.image_url} alt={s.code} /><div><b>{s.code}</b> — {s.category}<div><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => { setEditing(s.id); setCode(s.code); setCategory(s.category); setImage(s.image_url); setMessage(""); window.scrollTo(0, 0); }}>Redaktə et</Button> | <Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm("Smaylik silinsin?")) return; setBusy(true); try { await remove({ data: { id: s.id } }); await cache.invalidateQueries({ queryKey: ["smileys"] }); if (editing === s.id) reset(); setMessage("Smaylik silindi"); } catch (err) { setMessage(err instanceof Error ? err.message : "Silinmədi"); } finally { setBusy(false); } }}>Sil</Button></div></div></div>)}
    <div className="game-row"><Link to="/admin">Admin panel</Link></div>
  </>;
}