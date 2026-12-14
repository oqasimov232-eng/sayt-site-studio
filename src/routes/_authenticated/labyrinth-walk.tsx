import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { LabyrinthView, type LabEvents } from "@/components/labyrinth-view";
import { gameHead, profileQuery } from "@/lib/game-data";
import { equippedItemsQuery } from "@/lib/items-data";
import { LabLive } from "@/components/lab-live";
import { labClock, labyrinthQuery } from "@/lib/labyrinth-data";
import { labyrinthAction } from "@/lib/labyrinth.functions";

export const Route = createFileRoute("/_authenticated/labyrinth-walk")({
  staticData: { sitemap: false },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(profileQuery(context.user.id)),
      context.queryClient.fetchQuery(labyrinthQuery(context.user.id)),
      context.queryClient.ensureQueryData(equippedItemsQuery(context.user.id)),
    ]);
  },
  head: () => gameHead("Labirint", "Meşə Labirintində gəzinti."),
  component: LabyrinthWalk,
});

function LabyrinthWalk() {
  const { user } = Route.useRouteContext();
  const { data: s } = useSuspenseQuery(labyrinthQuery(user.id));
  const { data: worn } = useSuspenseQuery(equippedItemsQuery(user.id));
  const act = useServerFn(labyrinthAction);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const events = useMemo<LabEvents>(() => {
    const key = labyrinthQuery(user.id).queryKey, profile = profileQuery(user.id).queryKey;
    return {
      chest: async (idx, pos, dir) => {
        const next = await act({ data: { action: "chest", idx, pos, dir } });
        cache.setQueryData(key, next);
        void cache.invalidateQueries({ queryKey: profile });
        if (!next.run) await navigate({ to: "/labyrinth" });
        return next.message ?? "Sandıq açıldı.";
      },
      fight: async (idx, kind, pos, dir) => {
        const next = await act({ data: { action: "fight", idx, kind, pos, dir } });
        cache.setQueryData(key, next);
        if (!next.run && !next.battle) { await navigate({ to: "/labyrinth" }); return; }
        if (!next.battle) throw new Error("Döyüş başlamadı.");
        await navigate({ to: "/battle/$id", params: { id: next.battle } });
      },
      exit: async (pos, dir) => {
        const next = await act({ data: { action: "exit", pos, dir } });
        cache.setQueryData(key, next);
        void cache.invalidateQueries({ queryKey: profile });
        await navigate({ to: "/labyrinth" });
      },
    };
  }, [act, cache, navigate, user.id]);
  const run = s.run;
  const expire = async () => {
    // The server closes the walk; if its count is a moment behind, the next report closes it.
    try {
      const next = await act({ data: { action: "tick" } });
      cache.setQueryData(labyrinthQuery(user.id).queryKey, next);
      if (!next.run) await navigate({ to: "/labyrinth" });
    } catch { /* the next report tries again */ }
  };
  // Walking time is counted by the server only between these reports, so it stops when the page is hidden or closed.
  const walking = s.battle ? null : run?.started_at ?? null;
  useEffect(() => {
    if (!walking) return;
    let busy = false;
    const beat = async () => {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const next = await act({ data: { action: "tick" } });
        cache.setQueryData(labyrinthQuery(user.id).queryKey, next);
        if (!next.run) await navigate({ to: "/labyrinth" });
      } catch { /* the next report tries again */ } finally { busy = false; }
    };
    const id = window.setInterval(() => void beat(), 15000), seen = () => void beat();
    document.addEventListener("visibilitychange", seen);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", seen); };
  }, [walking, act, cache, navigate, user.id]);
  return <GameShell userId={user.id}>
    <GameRow><strong>Meşə Labirinti</strong></GameRow><div className="wap-divider" />
    {s.battle ? <p className="lab-enter"><Link to="/battle/$id" params={{ id: s.battle }}>Döyüşə qayıt</Link></p>
      : s.open && run ? <><LabTimer key={run.started_at} seconds={run.left} onEnd={() => void expire()} /><LabyrinthView layers={worn.map(o => ({ key: o.id, ...o.item }))} events={events}
        run={{ key: run.started_at, seed: run.seed, chests: run.chests, mobs: run.mobs, bossDead: run.boss_dead, pos: run.pos, dir: run.dir }} /></>
      : <p className="game-inset lab-note">Aktiv gəzinti yoxdur.</p>}
    <LabLive rows={s.live} />
    <GameRow><Link to="/labyrinth">Labirintin girişi</Link></GameRow>
  </GameShell>;
}

/** Display-only countdown: it runs only while this page is visible, and every server answer sets it again. */
function LabTimer({ seconds, onEnd }: { seconds: number; onEnd: () => void }) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    let rest = seconds, last = Date.now(), done = false;
    setLeft(seconds);
    const id = window.setInterval(() => {
      const now = Date.now(), passed = (now - last) / 1000;
      last = now;
      if (document.hidden || passed > 2.5) return;
      rest = Math.max(0, rest - passed);
      setLeft(Math.round(rest));
      if (rest === 0 && !done) { done = true; end.current(); }
    }, 1000);
    return () => window.clearInterval(id);
  }, [seconds]);
  return <p className={left <= 300 ? "lab-timer lab-timer-low" : "lab-timer"} role="timer">Qalan vaxt: <b>{labClock(left)}</b></p>;
}
