import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { positionLabel, positionClass } from "@/lib/player-position";
import { levelTotalExp } from "@/lib/level";

export const Route = createFileRoute("/_authenticated/information")({
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Ümumi məlumat", "CLAN.AZ oyunçu məlumatları, oyun vəziyyəti və forum müzakirəsi."),
  component: Information,
});

function Information() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  return <GameShell userId={user.id}><div className="game-information">
    <p>Siz Online döyüş oyunundasız . Oyuna Daxil olduqda size sade eşyalar verilir . Vəhşi moblar, duel döyüşləri və döyüş mükafatları hələ istifadəyə verilməyib.<br />
    Her bir nikin qabaqında gördüyünüz []reqem onun merhelesini gösterir. Sizin merheleniz [{p.level}], tecrübeniz {p.exp}, tecrübe göstəricinizin hədəfi isə {levelTotalExp(p.level + 1)}-dir.</p>
    <p><b>Eşyalar:</b><br />Sizin eşyalarınızı «Eşya Çantası» bölməsində görə, geyinə və çıxara bilərsiniz. Əşya alma və güc artırma sistemi hələ istifadəyə verilməyib.</p>
    <p>İstifadeciler 2 hisseye bölünüb:<br /><b><span className={positionClass("insan")}>İnsan</span> ve <span className={positionClass("vampir")}>Vampir</span></b><br />Sizin mövqeyiniz: <b className={positionClass(p.side)}>{positionLabel(p.side)}</b>.<br />Qızılınız: {p.gold}, Brilliant: {p.brilliant}, Enerjiniz: {p.energy}.<br />Qələbələriniz: {p.wins}, məğlubiyyətləriniz: {p.losses}, heç-heçələriniz: {p.draws}.<br />Duel və rəqibə görə ranq mükafatları hələ aktiv deyil.</p>
    <p><u>Elave melumat ucun</u><br />» <Link className="game-text-link" to="/forum" search={{}}>Forum Müzakire</Link></p>
    <Link className="game-text-link" to="/help">Kömek</Link>
  </div></GameShell>;
}