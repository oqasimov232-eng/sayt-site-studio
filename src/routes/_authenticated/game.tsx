import { auctionCountQuery } from "@/lib/auction-data";
import { clansQuery } from "@/lib/clans-data";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { isAdminQuery } from "@/lib/items-data";
import { bagUpgradeQuery, useBagUpgrade } from "@/lib/bag-upgrades-data";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { YolkaNotice } from "@/components/yolka-notice";
import { AnnouncementNotice } from "@/components/announcement-notice";
import { yolkaAssets } from "@/lib/yolka-assets";
import { arenaQuery, gameHead, onlineQuery, profileQuery } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { freeBonus } from "@/lib/bonus-rules";
import { bagItemCountQuery, bagStoneCountQuery } from "@/lib/menu-counts";
import { ItemTransfers, transfersQuery } from "@/components/item-transfers";
import { PlayerGuide } from "@/components/player-guide";
import { ZombieInvitations } from "@/components/zombie-invitations";
import transparentDiamond from "@/assets/game-diamond-transparent.png";
import { useT } from "@/lib/i18n";
import lotteryIcon from "@/assets/lottery-icon.png.asset.json";
import labyrinthIcon from "@/assets/game-labyrinth-gate.png.asset.json";
import tournamentIcon from "@/assets/game-tournament.png.asset.json";
import { lotteryFundQuery } from "@/lib/lottery-data";
import { factionTournamentQuery } from "@/lib/faction-tournament-data";
import { factionCanBuy } from "@/lib/faction-tournament-rules";
const a = { ...gameAssets, transparentDiamond, yolka: yolkaAssets.menu, lottery: lotteryIcon.url, labyrinth: labyrinthIcon.url, tournament: tournamentIcon.url };

export const Route = createFileRoute("/_authenticated/game")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { const q = context.queryClient; void q.prefetchQuery(bagItemCountQuery(context.user.id)); void q.prefetchQuery(bagStoneCountQuery(context.user.id)); await Promise.all([q.ensureQueryData(profileQuery(context.user.id)), q.ensureQueryData({ ...onlineQuery, staleTime: 0 }), q.ensureQueryData(bagUpgradeQuery(context.user.id)), q.ensureQueryData({ ...arenaQuery, staleTime: 0 }), q.ensureQueryData({ ...auctionCountQuery, staleTime: 0 }), q.ensureQueryData({ ...lotteryFundQuery, staleTime: 0 }), q.ensureQueryData({ ...clansQuery, staleTime: 0 }), q.ensureQueryData(transfersQuery(context.user.id))]); },
  errorComponent: () => <div className="game-inset">Menyu açılmadı. <Link to="/game">Yenidən aç</Link></div>,
  notFoundComponent: () => <div className="game-inset">Menyu tapılmadı.</div>,
  head: () => gameHead("Oyun menyusu", "CLAN.AZ döyüşçü menyusu, çat və onlayn oyunçular."), component: Game,
});
function Game() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: online } = useSuspenseQuery(onlineQuery);
  const { capacity: bagCapacity } = useBagUpgrade(user.id);
  const items = useQuery({ ...bagItemCountQuery(user.id), throwOnError: false });
  const stones = useQuery({ ...bagStoneCountQuery(user.id), throwOnError: false });
  const bagCount = !items.isError && !stones.isError && items.data !== undefined && stones.data !== undefined ? items.data + stones.data : undefined;
  const { data: arena = [] } = useQuery(arenaQuery);
  const { data: lots = 0 } = useQuery(auctionCountQuery);
  const { data: clans = [] } = useQuery(clansQuery);
  const { data: lotteryFund } = useQuery(lotteryFundQuery);
  const { data: isAdmin } = useQuery(isAdminQuery(user.id));
  // Read after the menu is shown, so the invitation never delays opening it.
  const { data: tour } = useQuery({ ...factionTournamentQuery(user.id), staleTime: 60_000, throwOnError: false });
  const canJoin = tour !== undefined && factionCanBuy(p.level, p.side, p.gold, tour.ticket, tour.active_seconds ?? 0, tour.sales_open === true);
  const t = useT();
  const groups: string[][][] = [
    [["online", `${t("Hal-hazırda Online")} (${online.length})`, "/online"], ["yolka", "Yeni İl Yolkası", "/yolka"], ["arena", `${t("Arena")} (${arena.length})`, "/arena"], ["group", t("Qrup Döyüşləri"), "/groups"], ["tournament", "Turnir", "/faction-tournament"], ["group", t("Klan Döyüşləri")], ["labyrinth", "Labirint", "/labyrinth"], ["chat", t("Çat Söhbət"), "/chat"], ["forum", t("Forum Müzakire"), "/forum"]],
    [["task", `${t("Günün Tapşırıqları")} (6)`, "/quests"], ["castle", t("Qorxulu Qalalar"), "/castles"], ["mob", t("Vəhşi Moblar"), "/mobs"]],
    [["transparentDiamond", t("Brilliant Hesabını artır"), "/brilliant"], ["warrior", `${t("Menim Döyüşçüm")} [${p.level}]`, "/warrior"], ["bag", `${t("Eşya Çantası")}${bagCount === undefined ? "" : ` (${bagCount}/${bagCapacity})`}`, "/bag"], ["forge", t("Demirçixana"), "/blacksmith"], ["bonus", freeBonus(p as never) > 0 ? `${t("Güc Bonusları")} (+${freeBonus(p as never)})` : t("Güc Bonusları"), "/bonus"], ["settings", t("Şexsi Ayarlar"), "/settings"]],
    [["city", t("Menim Şeherim")], ["vip", t("Vip istifadəçi ol"), "/vip"], ["shop", t("Merkezi Dükan"), "/shop"], ["auction", `${t("Auksion")} (${lots})`, "/auction"], ["bank", t("Bank Xidmetleri"), "/bank"], ["lottery", `Qızıl Lotereyası${lotteryFund === undefined ? "" : ` [${lotteryFund.toLocaleString("az-AZ")} Q]`}`, "/lottery"]],
    [["clan", `${t("Klanlar")} (${clans.length})`, "/clans"], ["ranking", t("Top Reyting"), "/ranking"], ["admin", t("İdare heyeti"), "/staff"], ["rules", t("Melumat ve Qaydalar"), "/help"], ...(isAdmin ? [["settings", t("Admin panel"), "/admin"]] : [])],
  ];
  return <GameShell userId={user.id}><ZombieInvitations userId={user.id} /><ItemTransfers userId={user.id} /><AnnouncementNotice userId={user.id} /><YolkaNotice userId={user.id} /><PlayerGuide level={p.level} />{groups.map((group, i) => <div key={i} className="game-menu-group"><div className="wap-divider" />{group.map(([icon, label, to]) => <GameRow key={label} icon={a[icon as keyof typeof a]}>{to === "/faction-tournament" ? <Link to="/faction-tournament">{label}{canJoin && <span className="game-join-blink"> (Qoşul!)</span>}</Link> : to === "/lottery" ? <Link to="/lottery" search={{ page: 1 }}>{label}</Link> : to === "/quests" ? <Link to="/quests">{label}</Link> : to === "/clans" ? <Link to="/clans">{label}</Link> : to === "/castles" ? <Link to="/castles">{label}</Link> : to === "/vip" ? <Link to="/vip">{label}</Link> : to === "/ranking" ? <Link to="/ranking">{label}</Link> : to === "/blacksmith" ? <Link to="/blacksmith">{label}</Link> : to === "/brilliant" ? <Link to="/brilliant">{label}</Link> : to === "/help" ? <Link to="/help">{label}</Link> : to === "/forum" ? <Link to="/forum">{label}</Link> : to === "/settings" ? <Link to="/settings">{label}</Link> : to === "/online" ? <Link to="/online">{label}</Link> : to === "/yolka" ? <Link to="/yolka">{label}</Link> : to === "/chat" ? <Link to="/chat">{label}</Link> : to === "/labyrinth" ? <Link to="/labyrinth">{label}</Link> : to === "/warrior" ? <Link to="/warrior">{label}</Link> : to === "/bag" ? <Link to="/bag">{label}</Link> : to === "/shop" ? <Link to="/shop">{label}</Link> : to === "/bank" ? <Link to="/bank">{label}</Link> : to === "/bonus" ? <Link to="/bonus">{label}</Link> : to === "/staff" ? <Link to="/staff">{label}</Link> : to === "/admin" ? <Link to="/admin">{label}</Link> : to === "/arena" ? <Link to="/arena">{label}</Link> : to === "/auction" ? <Link to="/auction">{label}</Link> : to === "/mobs" ? <Link to="/mobs">{label}</Link> : to === "/groups" ? <Link to="/groups">{label}</Link> : <Button variant="ghost" className="game-menu-button" onClick={() => toast(t("Bu bölmə hələ hazır deyil"))}>{label}</Button>}</GameRow>)}</div>)}</GameShell>;
}