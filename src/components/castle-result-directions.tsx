import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { lightCastleAction } from "@/lib/castles.functions";
import { lightCastleQuery } from "@/lib/castles-data";
import { castleDirections } from "@/lib/castle-rules";
import { advanceCastleFromResult } from "@/lib/castle-result-navigation";
import forwardIcon from "@/assets/castle-result-forward.png.asset.json";
import backIcon from "@/assets/castle-result-back.png.asset.json";

export function CastleResultDirections({ userId, coordinate }: { userId: string; coordinate: number }) {
  const action = useServerFn(lightCastleAction);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const lock = useRef(false);
  const [pendingDirection, setPendingDirection] = useState<"forward" | "back" | null>(null);
  const [error, setError] = useState("");
  const directions = castleDirections(coordinate);
  async function move(direction: "forward" | "back") {
    if (lock.current) return;
    lock.current = true; setPendingDirection(direction); setError("");
    try {
      await advanceCastleFromResult(direction,
        (kind) => action({ data: { action: kind } }),
        (state) => cache.setQueryData(lightCastleQuery(userId).queryKey, state),
        (battle) => battle
          ? navigate({ to: "/battle/$id", params: { id: battle } })
          : navigate({ to: "/castles/light/explore" }),
      );
    } catch (e) { setError(e instanceof Error ? e.message : "Yenidən cəhd edin."); }
    finally { lock.current = false; setPendingDirection(null); }
  }
  return <nav className="castle-result-directions" aria-label="Döyüşdən sonra">
    {directions.forward && <Button variant="ghost" disabled={pendingDirection !== null} className={pendingDirection === "forward" ? "" : "disabled:opacity-100"} onClick={() => move("forward")}><img src={forwardIcon.url} alt="" width={20} height={21} />İrəli</Button>}
    {directions.back && <Button variant="ghost" disabled={pendingDirection !== null} className={pendingDirection === "back" ? "" : "disabled:opacity-100"} onClick={() => move("back")}><img src={backIcon.url} alt="" width={20} height={21} />Geri</Button>}
    {error && <p role="alert" className="game-flash">{error}</p>}
    <Link to="/game">Ana səhifə</Link>
  </nav>;
}