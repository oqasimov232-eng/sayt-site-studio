import { Link } from "@tanstack/react-router";
import portrait from "@/assets/new-player-guide-framed.png.asset.json";
import { showPlayerGuide } from "@/lib/player-guide";

export function PlayerGuide({ level }: { level: number }) {
  if (!showPlayerGuide(level)) return null;
  return <section className="game-guide" aria-label="İlk tapşırıq">
    <img className="game-guide-portrait" src={portrait.url} alt="Bələdçi" width={80} height={74} />
    <p>KLAN.AZ döyüş oyununa xoş gelmisiz!Men bu oyunda müeyyen yere geder size kömeklik edeceyem. Size ilk kömeyim. Siz <Link to="/castles">Qorxulu qalalar</Link> bölmesine daxil olub, ilk tapşırıq keçmelisiz verilen <Link to="/quests">Tapşırıqlardan</Link> size en yaxını sizden irelide olan 312-ci kordinatdı. Siz bu kordinanta çataraq tecrübe ve qızıl qazanacaqsız. Bunun üçün <Link to="/castles">Qorxulu qalalar</Link> bölmesinden qarşınızı kesen moblara hucum edib qalib gelmeniz lazımdır.İlk tapşırıqda size uğurlar.</p>
  </section>;
}
