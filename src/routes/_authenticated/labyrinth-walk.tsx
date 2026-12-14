import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { LabyrinthView, type LabEvents } from "@/components/labyrinth-view";
import { gameHead, profileQuery } from "@/lib/game-data";
import { equippedItemsQuery } from "@/lib/items-data";
import { labClock, labSecondsLeft, labyrinthQuery } from "@/lib/labyrinth-data";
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
    try { cache.setQueryData(labyrinthQuery(user.id).queryKey, await act({ data: { action: "read" } })); } catch { /* the entry page reads again */ }
    await navigate({ to: "/labyrinth" });
  };
  return <GameShell userId={user.id}>
    <GameRow><strong>Meşə Labirinti</strong></GameRow><div className="wap-divider" />
    {s.battle ? <p className="lab-enter"><Link to="/battle/$id" params={{ id: s.battle }}>Döyüşə qayıt</Link></p>
      : s.open && run ? <><LabTimer key={run.started_at} seconds={labSecondsLeft(run.ends_at, s.now)} onEnd={() => void expire()} /><LabyrinthView layers={worn.map(o => ({ key: o.id, ...o.item }))} events={events}
        run={{ key: run.started_at, seed: run.seed, chests: run.chests, mobs: run.mobs, bossDead: run.boss_dead, pos: run.pos, dir: run.dir }} /></>
      : <p className="game-inset lab-note">Aktiv gəzinti yoxdur.</p>}
    <GameRow><Link to="/labyrinth">Labirintin girişi</Link></GameRow>
  </GameShell>;
}

/** Display-only countdown: the server closes the walk by its own clock, this only shows the remaining time and leaves at zero. */
function LabTimer({ seconds, onEnd }: { seconds: number; onEnd: () => void }) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const deadline = Date.now() + seconds * 1000;
    let done = false;
    const tick = () => {
      const now = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setLeft(now);
      if (now === 0 && !done) { done = true; end.current(); }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [seconds]);
  return <p className={left <= 300 ? "lab-timer lab-timer-low" : "lab-timer"} role="timer">Qalan vaxt: <b>{labClock(left)}</b></p>;
}
