import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "./game-shell";
import { Button } from "./ui/button";
import { isAdminQuery } from "@/lib/items-data";
import { visualProductsQuery } from "@/lib/visual-products-data";
import { saveVisualProduct, retireVisualProduct } from "@/lib/visual-products.functions";
import { visualProductSchema } from "@/lib/visual-product-rules";
import { avatarUploadLimit, prepareAvatarImage } from "@/lib/avatar-image";

export function AdminVisualProducts({ userId, kind }: { userId: string; kind: "gift" | "avatar" }) {
  const { data: admin } = useSuspenseQuery(isAdminQuery(userId));
  return <GameShell userId={userId}>{admin ? <CatalogForm kind={kind} /> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}</GameShell>;
}
function CatalogForm({ kind }: { kind: "gift" | "avatar" }) {
  const { data: products } = useSuspenseQuery(visualProductsQuery);
  const cache = useQueryClient(); const save = useServerFn(saveVisualProduct); const remove = useServerFn(retireVisualProduct);
  const [image, setImage] = useState(""); const [price, setPrice] = useState(""); const [id, setId] = useState<string>(); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const [fileKey, setFileKey] = useState(0);
  const reset = () => { setImage(""); setPrice(""); setId(undefined); setFileKey(k => k + 1); };
  const read = async (file?: File) => {
    if (!file) return;
    const limit = kind === "avatar" ? avatarUploadLimit : 400000;
    if (file.size > limit || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { setMessage(`PNG, JPG, GIF və ya WebP seçin (maksimum ${kind === "avatar" ? "10MB" : "400KB"}).`); return; }
    if (kind === "avatar") {
      setBusy(true); setImage("");
      try { setImage(await prepareAvatarImage(file)); setMessage(""); }
      catch (err) { setMessage(err instanceof Error ? err.message : "Şəkil oxunmadı"); }
      finally { setBusy(false); }
      return;
    }
    const reader = new FileReader(); reader.onload = () => { setImage(String(reader.result)); setMessage(""); }; reader.onerror = () => setMessage("Şəkil oxunmadı"); reader.readAsDataURL(file);
  };
  return <><div className="wap-title">{id ? "Redaktə et" : kind === "gift" ? "Hədiyyə əlavə et" : "Avatar əlavə et"}</div>
    <form className="game-inset game-admin-form" onSubmit={async e => {
      e.preventDefault(); const parsed = visualProductSchema.safeParse({ id, kind, image_url: image, price_brilliant: Number(price), in_shop: true });
      if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Məlumatları yoxlayın"); return; }
      setBusy(true); try { await save({ data: parsed.data }); await cache.invalidateQueries({ queryKey: ["visual-products"] }); reset(); setMessage("Yadda saxlanıldı"); } catch (err) { setMessage(err instanceof Error ? err.message : "Yadda saxlanılmadı"); } finally { setBusy(false); }
    }}>
      <label>Şəkil<input key={fileKey} type="file" disabled={busy} accept="image/png,image/jpeg,image/gif,image/webp" onChange={e => void read(e.target.files?.[0])} /></label>
      {image && <img className="visual-product-image" src={image} alt={kind === "gift" ? "Hədiyyə" : "Avatar"} />}
      <label>Qiyməti (Brilliant)<input required inputMode="numeric" value={price} onFocus={e => e.currentTarget.select()} onChange={e => setPrice(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9))} /></label>
      <Button variant="wap" disabled={busy || !image} type="submit">{busy ? "Gözləyin…" : "Yadda saxla"}</Button>
      {id && <Button variant="ghost" className="game-text-link" onClick={reset}>Ləğv et</Button>}
      {message && <p role="status" className="wap-error">{message}</p>}
    </form>
    {products.filter(p => p.kind === kind && p.in_shop).map(p => <div className="visual-product-row" key={p.id}><img className="visual-product-image" src={p.image_url} alt={kind === "gift" ? "Hədiyyə" : "Avatar"} /><div>{p.price_brilliant} Brilliant<div><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => { setId(p.id); setImage(p.image_url); setPrice(String(p.price_brilliant)); setMessage(""); window.scrollTo(0, 0); }}>Redaktə et</Button> | <Button variant="ghost" className="game-text-link" disabled={busy} onClick={async () => { if (!window.confirm("Silinsin?")) return; setBusy(true); try { await remove({ data: { id: p.id } }); await cache.invalidateQueries({ queryKey: ["visual-products"] }); if (id === p.id) reset(); } catch (err) { setMessage(err instanceof Error ? err.message : "Silinmədi"); } finally { setBusy(false); } }}>Sil</Button></div></div></div>)}
    <div className="game-row"><Link to="/admin">Admin panel</Link></div>
  </>;
}