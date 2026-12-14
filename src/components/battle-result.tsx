import { BattleLine } from "./battle-line";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { battleDropNotice, battleHealth, finalStrike } from "@/lib/battle-result";
import { rarityClass, rarityText } from "@/lib/items-data";
import { RarityIcon } from "@/components/rarity-icon";
import experienceIcon from "@/assets/battle-experience.png.asset.json";
import vipMedal from "@/assets/vip-medal.png.asset.json";
import coinIcon from "@/assets/battle-coin.png.asset.json";
import { yolkaAssets } from "@/lib/yolka-assets";
import { yolkaOrnaments } from "@/lib/yolka-rules";
import { CastleResultDirections } from "@/components/castle-result-directions";

type Result = {
  id: string; status: string; player_hp: number; player_max: number;
  mob_hp: number; mob_max: number; drop_item: string | null;
  drop_rarity: string | null; drop_note: string | null;
  drop_owned_item?: string | null;
  drop_gold?: number | null;
  drop_exp?: number | null;
  drop_ornament?: number | null;
  drop: { name: string; icon_url: string | null } | null;
};

function Strike({ text }: { text: string }) { return <BattleLine line={text} />; }

function Health({ label, current, maximum }: { label: string; current: number; maximum: number }) {
  const hp = battleHealth(current, maximum);
  return <div className="game-result-health"><span>{label}:</span><span className="game-result-meter">
    <progress aria-label={label} value={hp.remaining} max={hp.maximum || 1} />
    <span>{hp.remaining}/{hp.maximum}</span>
  </span></div>;
}

export function BattleResult({ battle: b, lines, levelUp, castleReturn = null, zombieRoom, vip = false, potion, castleMovement }: { castleMovement?: { userId: string; coordinate: number }; potion?: { id: string; name: string; icon_url: string } | null; battle: Result; lines: string[]; levelUp?: number | undefined; castleReturn?: "light" | "big" | "zombie" | "labyrinth" | null; zombieRoom?: string | null; vip?: boolean }) {
  const [rewards, setRewards] = useState(false);
  const won = b.status === "won";
  const note = battleDropNotice(b.drop_note);
  const ornament = b.drop_ornament ? yolkaOrnaments[b.drop_ornament - 1] : undefined;
  return <section className="game-result">
    <h1 className={`wap-title game-result-title ${won ? "game-result-victory" : b.status === "lost" ? "game-result-defeat" : ""}`}>
      {won ? "Siz Qalib Gəldiz!" : b.status === "lost" ? "Siz Məğlub Oldunuz!" : "Heç-heçə!"}
    </h1>
    {!rewards ? <>
      <div className="game-result-strikes">
        <div><Strike text={finalStrike(lines[0], true)} /></div>
        <Health label="Sizin canınız" current={b.player_hp} maximum={b.player_max} />
        <div><Strike text={finalStrike(lines[1], false)} /></div>
        <Health label="Rəqibin canı" current={b.mob_hp} maximum={b.mob_max} />
      </div>
      {won && <Button variant="ghost" className="game-result-rewards-link" onClick={() => setRewards(true)}><span aria-hidden="true">✔</span> Əldə etdikləriniz</Button>}
    </> : <>
      <div className="game-result-rewards">
        <div><img src={experienceIcon.url} alt="" /> Təcrübə: +{b.drop_exp ?? (vip ? 32 : 16)}{vip && <img className="vip-medal" src={vipMedal.url} alt="VIP" />}</div>
        <div><img src={coinIcon.url} alt="" /> Qızıl: +{b.drop_gold ?? 10}</div>
      </div>
      {levelUp && <div className="game-result-victory game-result-level">Təbriklər! Siz {levelUp} səviyyəyə keçdiniz!</div>}
      <div className="game-result-loot" role="status">
        {b.drop && b.drop_item ? <div className="game-result-item">
          {b.drop.icon_url && <span className={`rarity-frame ${rarityClass(b.drop_rarity ?? undefined)}`}><RarityIcon src={b.drop.icon_url} rarity={b.drop_rarity} alt="" /></span>}
          <span><Link to="/item/$id" params={{ id: b.drop_item }} search={{ own: b.drop_owned_item ?? undefined }} className={rarityText(b.drop_rarity ?? undefined)}>{b.drop.name}</Link> çantanıza göndərildi.</span>
        </div> : !note && !ornament ? "Siz heç bir əşya əldə etmədiniz!" : null}
        {potion && <div className="game-result-item"><span className="rarity-frame"><img src={potion.icon_url} alt="" width={40} height={40} /></span><span><Link to="/bag" search={{ view: "potions" }}>{potion.name}</Link> çantanıza göndərildi.</span></div>}
        {ornament && <div className="game-result-item"><span className="rarity-frame"><img src={yolkaAssets.ornaments[b.drop_ornament! - 1]} alt="" width={40} height={40} /></span><span><Link to="/yolka">{ornament}</Link> yolka bəzəyi qazandınız.</span></div>}
        {note && <div>{note}</div>}
      </div>
    </>}
    {(rewards || !won) && (castleReturn === "light" && castleMovement ? <CastleResultDirections {...castleMovement} /> : <nav className="game-result-nav" aria-label="Döyüşdən sonra">{castleReturn === "zombie" && zombieRoom ? <Link to="/castles/zombie/room/$id" params={{ id: zombieRoom }}>Zombie Castle davam et</Link> : castleReturn === "labyrinth" ? <Link to="/labyrinth-walk">Labirintə Qayıt</Link> : castleReturn ? <Link to={castleReturn === "big" ? "/castles/big/explore" : "/castles/light/explore"}>Qalaya Qayıt</Link> : <Link to="/mobs">Vəhşi moblar</Link>}{castleReturn !== "zombie" && <Link to="/game">Ana səhifə</Link>}</nav>)}
  </section>;
}