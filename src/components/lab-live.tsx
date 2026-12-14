import { labClock, type LabLiveRow } from "@/lib/labyrinth-data";

/** Who is walking the labyrinth right now: nickname, opened chests and walking time left, as the server last saw them. */
export function LabLive({ rows }: { rows: LabLiveRow[] | undefined }) {
  if (!rows?.length) return null;
  return <ul className="lab-live" aria-label="Labirintdə olanlar">
    {rows.map(p => <li key={p.login}><b>{p.login}</b>: {p.chests} sandıq · {p.boss_dead ? "Hökmdar məğlub" : `${labClock(p.left)} qalıb`}</li>)}
  </ul>;
}
