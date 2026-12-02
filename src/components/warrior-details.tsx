import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameRow } from "./game-shell";
import { membershipQuery } from "@/lib/clans-data";
import { presenceQuery } from "@/lib/game-data";
import { giftsQuery } from "@/lib/visual-products-data";
import { violationsQuery } from "@/lib/moderation-data";
import { playerMedalsQuery } from "@/lib/medals-data";
import { banScopeLabel, banDurationLabel } from "@/lib/moderation-rules";
import { statIcons as si } from "@/lib/stat-icons";
import giftsIcon from "@/assets/gifts-icon.png.asset.json";

const fmt = (iso: string) => new Date(iso).toLocaleString("az-AZ", { timeZone: "Asia/Baku", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function WarriorMembership({ target }: { target: string }) {
  const { data: membership } = useSuspenseQuery(membershipQuery(target));
  return <div><img className="stat-icon" src={si.clan} alt="" /> {membership ? <>Üzv olduğu klan: <Link to="/clan/$id" params={{ id: membership.clan_id }}>{membership.clans?.name}</Link></> : "Heç bir klana üzv deyil"}</div>;
}

export function WarriorMedals({ target }: { target: string }) {
  const { data: medals } = useSuspenseQuery(playerMedalsQuery(target));
  return medals.length > 0 ? <><div className="game-section-title">⭐ Medalları</div><div className="profile-medals">{medals.map(m => m.game_medals && <Link key={m.id} to="/medal/$id" params={{ id: m.id }} aria-label={m.game_medals.name}><img src={m.game_medals.image_url} alt={m.game_medals.name} /></Link>)}</div></> : null;
}

export function WarriorViolations({ target }: { target: string }) {
  const { data: violations } = useSuspenseQuery(violationsQuery(target));
  return <details className="game-violations"><summary className="game-row"><img src={si.elave} alt="" /><span>Qayda pozuntuları ({violations.rows.length})</span><span className="game-violations-arrow" aria-hidden="true">›</span></summary><div className="game-violations-content">{violations.rows.length === 0 ? <p>Qayda pozuntusu yoxdur.</p> : violations.rows.map(b => <div className="game-violation" key={b.id}><b>{banScopeLabel(b.scope)} — {banDurationLabel(b.duration_seconds)}</b><p>Səbəb: {b.reason}</p><div>{fmt(b.created_at)} — {fmt(b.until_at)}</div><div className={Date.parse(b.until_at) > violations.serverNow && !b.revoked_at ? "game-vampire-name" : "game-stat"}>{b.revoked_at ? "Administrator tərəfindən açılıb" : Date.parse(b.until_at) > violations.serverNow ? "Ban aktivdir" : "Müddəti bitib"}</div></div>)}</div></details>;
}

export function WarriorGifts({ target }: { target: string }) {
  const { data: gifts } = useSuspenseQuery(giftsQuery(target));
  return <><GameRow icon={giftsIcon.url}><Link to="/player-gifts/$id" params={{ id: target }}>Hediyyeler ({gifts.length})</Link></GameRow>{gifts.length > 0 && <div className="profile-gift-images">{gifts.map(g => <Link key={g.id} to="/player-gifts/$id" params={{ id: target }} aria-label="Hədiyyələr"><img src={g.image_url} alt="Hədiyyə" width={75} height={75} /></Link>)}</div>}</>;
}

export function WarriorActivity({ target, createdAt }: { target: string; createdAt: string }) {
  const { data: pres } = useSuspenseQuery(presenceQuery(target));
  const sec = pres && pres.today_date === pres.server_day ? pres.today_seconds : 0;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return <><div>{pres?.online ? "🟢" : "🔴"} <span className="game-stat">{pres?.online ? "Hal hazırda oyundadır" : "Hal hazırda oyunda deyil"}</span></div>{sec > 0 ? <div>⏱️ Bu gün aktiv olub: <span className="game-stat">{h > 0 ? `${h} saat ` : ""}{m} dəq</span></div> : <div>⏱️ Son giriş: <span className="game-stat">{pres ? fmt(pres.last_seen) : "—"}</span></div>}<div>📅 Qeydiyyat tarixi: <span className="game-stat">{fmt(createdAt)}</span></div></>;
}