import { Link } from "@tanstack/react-router";
import { GameRow } from "./game-shell";
export function ClanNavigation({ id, panel = false }: { id?: string; panel?: boolean }) {
  return <><div className="wap-divider" />{id && <>{panel && <GameRow><Link to="/clan/$id/panel" params={{ id }}>Klan paneli</Link></GameRow>}<GameRow><Link to="/clan/$id" params={{ id }}>Klan info</Link></GameRow></>}<GameRow><Link to="/clans">Klanlar</Link></GameRow><GameRow><Link to="/clans/create">Klan Yarat</Link></GameRow></>;
}