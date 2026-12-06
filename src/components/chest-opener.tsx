import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import { CHEST_TAPS, chestTap } from "@/lib/chest-rules";

export type ChestBox = { box: number; image: string };
async function rewardIcon(name: string) {
  const stone = await supabase.from("game_consumables").select("icon_url").eq("name", name).limit(1).maybeSingle();
  if (stone.data?.icon_url) return stone.data.icon_url;
  const item = await supabase.from("game_items").select("icon_url").eq("name", name).limit(1).maybeSingle();
  return item.data?.icon_url ?? null;
}

/** Tap-to-open chest queue: boxes open one after another and cannot be skipped unless the server refuses. */
export function ChestOpener({ boxes, open, onDone, title }: { boxes: ChestBox[]; open: (box: number) => Promise<string>; onDone?: () => void; title?: string }) {
  const [queue, setQueue] = useState<ChestBox[]>([]);
  const [at, setAt] = useState(0), [taps, setTaps] = useState(0), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const [reward, setReward] = useState<{ name: string; icon: string | null } | null>(null), [error, setError] = useState("");
  useEffect(() => { if (queue.length === 0 && boxes.length > 0 && !failed) { setQueue(boxes); setAt(0); setTaps(0); setReward(null); setError(""); } }, [boxes, queue.length, failed]);
  const current = queue[at];
  if (!current || typeof document === "undefined") return null;
  async function tap() {
    if (busy || reward || error || !current) return;
    const next = chestTap(taps); setTaps(next.taps);
    if (!next.open) return;
    setBusy(true);
    try {
      const name = await open(current.box);
      setReward({ name, icon: null });
      void rewardIcon(name).then(icon => setReward(r => (r && r.name === name ? { name, icon } : r))).catch(() => {});
    } catch (e) { setError(e instanceof Error ? e.message : "Qutu açılmadı. Yenidən cəhd edin."); }
    finally { setBusy(false); }
  }
  function forward() {
    if (at + 1 < queue.length) { setAt(at + 1); setTaps(0); setReward(null); return; }
    setQueue([]); onDone?.();
  }
  return createPortal(<div className="chest-veil" role="dialog" aria-modal="true" aria-label="Qutu açılışı">
    <div className="chest-head">{title ? <b>{title}</b> : null}<span>Qutu {at + 1} / {queue.length}</span></div>
    <div className="chest-stage">
      {reward ? <div className="chest-rays" aria-hidden="true" /> : null}
      <button type="button" key={`${at}-${taps}`} className={`chest-box chest-tap-${taps}${reward ? " chest-opened" : ""}`} onClick={() => void tap()} aria-label={`${current.box}-ci qutu`}>
        <img src={current.image} alt="" width={150} height={150} draggable={false} />
      </button>
      {reward ? <div className="chest-reward" role="status">{reward.icon ? <img src={reward.icon} alt="" width={72} height={72} draggable={false} /> : null}<b>{reward.name}</b></div> : null}
    </div>
    {reward ? <>
      <div className="chest-hint">Çantanıza göndərildi!</div>
      <button type="button" className="chest-next" onClick={forward}>{at + 1 < queue.length ? "Növbəti qutu »" : "Bağla"}</button>
    </> : error ? <>
      <div className="chest-hint" role="alert">{error}</div>
      <button type="button" className="chest-next" onClick={() => { setFailed(true); setQueue([]); }}>Bağla</button>
    </> : <>
      <div className="chest-pips" aria-hidden="true">{Array.from({ length: CHEST_TAPS }, (_, i) => <i key={i} className={i < taps ? "on" : ""} />)}</div>
      <div className="chest-hint">{busy ? "Açılır…" : taps === 0 ? `Qutuya ${CHEST_TAPS} dəfə toxunun!` : `Yenə vurun! (${taps}/${CHEST_TAPS})`}</div>
    </>}
  </div>, document.body);
}
