import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { HUMAN_CHECK_EVENT } from "@/lib/human-check";
import { readMobConfirmation, answerMobConfirmation } from "@/lib/mob-confirmation.functions";

export function MobConfirmation({ userId, required }: { userId: string; required: boolean }) {
  const cache = useQueryClient(); const navigate = useNavigate();
  const key = ["mob-confirmation", userId];
  const { data, error, refetch } = useQuery({
    queryKey: key, queryFn: () => readMobConfirmation(), enabled: false,
    staleTime: 0, retry: false,
  });
  const [busy, setBusy] = useState(false);
  const [cooling, setCooling] = useState(false);
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);
  // Explicit entry read: the project's query client suppresses mount refetches.
  // Read once per session even when the profile snapshot is stale, and again whenever it says due.
  useEffect(() => {
    if (required || cache.getQueryData(key) === undefined) void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [required, refetch]);
  // A blocked dragon, mob or player-battle action announces the pending check from any page.
  useEffect(() => {
    const show = () => { void refetch(); };
    window.addEventListener(HUMAN_CHECK_EVENT, show);
    return () => window.removeEventListener(HUMAN_CHECK_EVENT, show);
  }, [refetch]);
  useEffect(() => {
    const seconds = data?.retry_seconds ?? 0;
    setCooling(seconds > 0);
    if (seconds <= 0) return;
    const timer = setTimeout(() => setCooling(false), seconds * 1000);
    return () => clearTimeout(timer);
  }, [data]);

  async function answer(choice: number) {
    if (!data?.id || inFlight.current || cooling) return;
    inFlight.current = true; setBusy(true); setMessage("");
    try {
      const result = await answerMobConfirmation({ data: { id: data.id, choice } });
      cache.setQueryData(key, result);
      if (!result.required) await cache.invalidateQueries({ queryKey: ["profile", userId] });
      else if (result.wrong && (result.retry_seconds ?? 0) > 10) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        await navigate({ to: "/", replace: true });
      }
      else if (result.wrong) await navigate({ to: "/game" }); // silent: no warning text
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Yenidən cəhd edin.");
    } finally { inFlight.current = false; setBusy(false); }
  }

  if ((!required && !data?.required) || data?.required === false) return null;
  return <section className="mob-confirmation" aria-label="Rəqəm təsdiqi">
    <b>Təsdiq</b>
    {data?.required && <>
      {data.image
        ? <><p>Davam etmək üçün şəkildəki rəqəmi seçin:</p><img className="mob-confirmation-digit" alt="Təsdiq rəqəmi" width={52} height={70} src={`data:image/svg+xml;utf8,${encodeURIComponent(data.image)}`} /></>
        : <p>Döyüşə davam etmək üçün <strong>[ {data.target} ]</strong> rəqəmini seçin:</p>}
      {cooling && (data.retry_seconds ?? 0) > 10 && <p className="text-destructive">Ardıcıl səhv cavab. 10 dəqiqə gözləyin.</p>}
      <div className="mob-confirmation-choices">
        {data.choices?.map(choice => <Button key={`${data.id}-${choice}`} variant="ghost"
          className="mob-confirmation-choice" disabled={busy || cooling}
          onClick={() => answer(choice)}>[ {choice} ]</Button>)}
      </div>
    </>}
    {error && <><p className="text-destructive">Təsdiq alınmadı.</p><Button variant="ghost" onClick={() => void refetch()}>[Yenidən yoxla]</Button></>}
    {message && <p className="text-destructive" role="status">{message}</p>}
  </section>;
}