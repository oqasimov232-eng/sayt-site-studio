import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { invitationLocked } from "@/lib/list-rules";
export function CombatInviteButton({ status, disabled = false, onInvite }: { status?: string | undefined; disabled?: boolean; onInvite: () => Promise<boolean> }) {
  const flight = useRef(false); const [sending, setSending] = useState(false); const [confirmed, setConfirmed] = useState<{ status?: string | undefined } | null>(null);
  useEffect(() => { if (invitationLocked(status)) setConfirmed(null); }, [status]);
  const locked = invitationLocked(status) || confirmed !== null && confirmed.status === status;
  return <Button variant="ghost" className="game-text-link" disabled={disabled || sending || locked} onClick={async () => {
    if (flight.current || locked) return;
    flight.current = true; setSending(true);
    try { if (await onInvite()) setConfirmed({ status }); } finally { flight.current = false; setSending(false); }
  }}>{locked || sending ? "[Çağırılıb]" : "[Çağır]"}</Button>;
}