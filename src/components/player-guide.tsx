import { Link } from "@tanstack/react-router";
import morqor from "@/assets/kahin-morqor.png.asset.json";
import { playerGuide, type GuideState } from "@/lib/player-guide";

export function PlayerGuide({ login, ...state }: GuideState & { login: string }) {
  const guide = playerGuide(state);
  return <section className="game-guide" aria-labelledby="morqor-title">
    <img className="game-guide-portrait" src={morqor.url} alt="Kahin Morqor" width={72} height={132} />
    <div className="game-guide-copy">
      <h2 id="morqor-title">Kahin Morqor</h2>
      <p>Ey <strong>{login}</strong>! <strong>{guide.nextLevel}-ci səviyyəyə</strong> çatmaq üçün sənə daha <strong>{guide.remainingExp.toLocaleString("az-AZ")} təcrübə</strong> lazımdır. Qılıncını hazırla, <Link to="/mobs">Vəhşi Moblarla döyüş</Link> və gücünü artır!</p>
      {(guide.bag === "full" || guide.bag === "near-full") && <p className="game-guide-warning">{guide.bag === "full" ? "Çantan doludur" : "Çantan dolmağa yaxındır"} ({state.bagCount}/{state.bagCapacity}). Yeni qənimətlərə yer aç: <Link to="/bag">lazımsız əşyalarını sat</Link> və ya <Link to="/auction">auksiona çıxar</Link>.</p>}
      {guide.bonus > 0 && <p><strong>+{guide.bonus} Güc Bonusun</strong> paylanmayıb. <Link to="/bonus">Parametrlərini gücləndir</Link>, döyüşə daha hazırlıqlı gir!</p>}
      {guide.bag !== "full" && guide.bag !== "near-full" && guide.bonus === 0 && <p><Link to="/quests">Günün tapşırıqlarını</Link> da unutma — əlavə mükafatlar səni gözləyir.</p>}
      <p className="game-guide-news">Qrup Döyüşləri oyuna əlavə edildi!</p>
    </div>
  </section>;
}
