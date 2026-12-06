import { memo, useEffect, useState } from "react";
import { Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setSnowEnabled, useSnowEnabled } from "@/lib/snow-preference";

export function SnowToggle() {
  const enabled = useSnowEnabled();
  return <Button type="button" variant="wap" aria-pressed={enabled} onClick={() => setSnowEnabled(!enabled)}><Snowflake aria-hidden="true" />Qar yağışı: {enabled ? "Söndür" : "Aktiv et"}</Button>;
}

export const Snowfall = memo(function Snowfall() {
  const enabled = useSnowEnabled();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  if (!enabled) return null;
  return <div className={`game-snow${hidden ? " game-snow-paused" : ""}`} aria-hidden="true">{Array.from({ length: 22 }, (_, index) => <span key={index}>❄</span>)}</div>;
});