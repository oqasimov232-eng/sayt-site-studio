import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { LabLive } from "@/components/lab-live";
import { labClock, labEntryLabel, labyrinthQuery, LAB_FOES } from "@/lib/labyrinth-data";
import { labyrinthAction } from "@/lib/labyrinth.functions";
import entranceAsset from "@/assets/labyrinth/entrance.webp.asset.json";
import chestAsset from "@/assets/labyrinth/chest.webp.asset.json";

export const Route = createFileRoute("/_authenticated/labyrinth")({
  staticData: { sitemap: false },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(profileQuery(context.user.id)),
      context.queryClient.fetchQuery(labyrinthQuery(context.user.id)),
    ]);
  },
  head: () => gameHead("Labirint", "Meşə Labirinti: sandıqlar, gəzən rəqiblər və Meşə Hökmdarı."),
  component: LabyrinthEntry,
});

const rarityName = (r?: string) => r === "green" ? "yaşıl" : "göy";
const duration = (s: number) => `${Math.floor(s / 60)} dəq ${s % 60} san`;

function LabyrinthEntry() {
  const { user } = Route.useRouteContext();
  const { data: s } = useSuspenseQuery(labyrinthQuery(user.id));
  const act = useServerFn(labyrinthAction);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function run(action: "enter" | "leave") {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMsg("");
    try {
      const next = await act({ data: { action } });
      cache.setQueryData(labyrinthQuery(user.id).queryKey, next);
      void cache.invalidateQueries({ queryKey: profileQuery(user.id).queryKey });
      if (action === "enter" && next.run) await navigate({ to: "/labyrinth-walk" });
    } catch (error) { setMsg(error instanceof Error ? error.message : "Əməliyyat alınmadı."); }
    finally { lock.current = false; setBusy(false); }
  }
  const entries = s.entries ?? 0, max = s.max ?? 2, price = s.price ?? 100;
  const label = labEntryLabel(entries, max, price);
  const last = s.last_result;
  return <GameShell userId={user.id}>
    <GameRow><strong>Labirint</strong></GameRow><div className="wap-divider" />
    <img className="lab-entrance" src={entranceAsset.url} alt="Meşə Labirintinin qədim darvazası" width={960} height={640} fetchPriority="high" />
    {!s.open ? <p className="game-inset lab-note">Labirint tezliklə açılacaq.</p> : <>
      <div className="lab-about">
        <p><b>Qalanın adı:</b> Meşə Labirinti</p>
        <p>Qədim meşənin içində azmış yollar, bağlı darvazalar və gizli sandıqlar var. Çıxışı tapın və onu qoruyan <b>Meşə Hökmdarını</b> məğlub edin.</p>
        <div className="lab-foes">
          {LAB_FOES.map((url, i) => <figure key={url}><img src={url} alt="" width={64} height={64} loading="lazy" /><figcaption>{["Skelet", "Canavar-Qurd", "Meşə Ruhu", "Meşə Hökmdarı"][i]}</figcaption></figure>)}
          <figure><img src={chestAsset.url} alt="" width={64} height={64} loading="lazy" /><figcaption>Sandıq</figcaption></figure>
        </div>
        <p><b>Giriş:</b> gündə 1-ci giriş pulsuz, 2-ci giriş {price} Brilliant. Gündə ən çox {max} giriş.</p>
        <p><b>Rəqiblər:</b> meşədə gəzən rəqiblər sizin gücünüzə görə qurulur (təxminən 78%), Meşə Hökmdarı isə sizinlə bərabər gücdədir. Hər döyüş 1 enerji aparır və adi mob döyüşü kimi təcrübə, Qızıl verir.</p>
        <p><b>Sandıqlar (20 ədəd):</b> Qızıl, təcrübə, Sehirli Məcun, nadir halda Ağ, Sarı və ya Qara Almaz. Bir gəzintidə sandıqlardan ən çox 1 Almaz çıxır.</p>
        <p><b>Sandıq qazancları:</b> sandığın içindəki dərhal göstərilir, amma hesaba yalnız Meşə Hökmdarını məğlub edib çıxışdan keçəndə verilir. Sona çatmasanız, vaxt bitərsə və ya gəzintini yarımçıq bitirsəniz, bütün sandıq qazancları yanır.</p>
        <p><b>Çıxış mükafatı:</b> 3000–6000 Qızıl, səviyyənizə uyğun göy və ya yaşıl əşya, az şansla Almaz.</p>
        <p><b>Vaxt:</b> hər gəzintiyə 1 saat verilir. Vaxt yalnız Labirintin içində olanda azalır. Vaxt bitəndə Labirint bağlanır, çıxış mükafatı və topladığınız sandıq qazancları verilmir.</p>
        <p>Məğlub olsanız gəzinti bitmir: qayıdıb davam edirsiniz.</p>
      </div>
      <p className="lab-count">Bugünkü giriş: {entries}/{max}</p>
      {s.battle ? <p className="lab-enter"><Link to="/battle/$id" params={{ id: s.battle }}>Döyüşə qayıt</Link></p>
        : s.run ? <>
          <p className="lab-enter"><Link to="/labyrinth-walk">Gəzintiyə davam et</Link></p>
          <p className="lab-count">Qalan vaxt: {labClock(s.run.left)}</p>
          <p className="lab-count">Sandıq: {s.run.chests.length}/20 · Məğlub rəqib: {s.run.mobs.length}{s.run.boss_dead ? " · Hökmdar məğlub edilib" : ""}</p>
          <p className="lab-leave"><Button type="button" variant="ghost" disabled={busy} onClick={() => { if (window.confirm("Gəzintini bitirmək istəyirsiniz? Çıxış mükafatı və bütün sandıq qazancları verilməyəcək.")) void run("leave"); }}>Gəzintini bitir</Button></p>
        </>
        : label ? <p className="lab-enter"><Button type="button" className="game-mob-attack lab-enter-btn" disabled={busy} onClick={() => void run("enter")}>{label}</Button></p>
        : <p className="game-inset lab-note">Bu gün Labirintə {max} dəfə girmisiniz. Sabah yenidən gəlin.</p>}
      <LabLive rows={s.live} />
      {msg && <p role="status" className="game-flash">{msg}</p>}
      {last && <div className="game-inset lab-result">
        <b>{last.finished ? "Son gəzinti: Labirintdən çıxdınız!" : last.timeout ? "Son gəzinti: 1 saatlıq vaxt bitdi, Labirint bağlandı." : "Son gəzinti yarımçıq bitdi."}</b>
        <p>Müddət: {duration(last.seconds)} · Sandıq: {last.chests} · Məğlub rəqib: {last.mobs}</p>
        {last.gold !== undefined && <p>Çıxış mükafatı: {last.gold} Qızıl{last.item ? `, ${last.item} (${rarityName(last.rarity)})` : ""}{last.stone ? `, ${last.stone}` : ""}</p>}
        {last.note && <p>{last.note}</p>}
        {last.loot.length > 0 && <p>{last.finished ? "Sandıqlardan verilənlər" : "Verilməyən sandıq qazancları"}: {last.loot.join(", ")}</p>}
      </div>}
    </>}
    <div className="wap-divider" />
    <GameRow><Link to="/game">Ana səhifə</Link></GameRow>
  </GameShell>;
}
