import { auctionCountQuery } from "@/lib/auction-data";
import { clansQuery } from "@/lib/clans-data";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { bagCapacity, isAdminQuery, ownedItemsQuery } from "@/lib/items-data";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { arenaQuery, gameHead, onlineQuery, profileQuery } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { freeBonus } from "@/lib/bonus-rules";
import { ownedConsumablesQuery } from "@/lib/consumables-data";
import { ZombieInvitations } from "@/components/zombie-invitations";
import transparentDiamond from "@/assets/game-diamond-transparent.png";
const a = { ...gameAssets, transparentDiamond };

export const Route = createFileRoute("/_authenticated/game")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(onlineQuery)]); },
  head: () => gameHead("Oyun menyusu", "CLAN.AZ döyüşçü menyusu, çat və onlayn oyunçular."), component: Game,
});
function Game() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: online } = useSuspenseQuery(onlineQuery);
  const { data: owned = [] } = useQuery(ownedItemsQuery(user.id));
  const { data: consumables = [] } = useQuery(ownedConsumablesQuery(user.id));
  const bagCount = owned.filter(o => !o.equipped).length + consumables.filter(c => c.kind === "stone").length;
  const { data: arena = [] } = useQuery(arenaQuery);
  const { data: lots = 0 } = useQuery(auctionCountQuery);
  const { data: clans = [] } = useQuery(clansQuery);
  const { data: isAdmin } = useQuery(isAdminQuery(user.id));
  const groups: string[][][] = [
    [["ranking", "Günün liderləri"], ["online", `Hal-hazırda Online (${online.length})`, "/online"], ["arena", `Arena (${arena.length})`, "/arena"], ["group", "Qrup Döyüşləri"], ["group", "Klan Döyüşləri"], ["chat", "Çat Söhbət", "/chat"], ["forum", "Forum Müzakire", "/forum"]],
    [["task", "Günün Tapşırıqları (6)"], ["castle", "Qorxulu Qalalar", "/castles"], ["mob", "Vəhşi Moblar", "/mobs"]],
    [["transparentDiamond", "Brilliant Hesabını artır", "/brilliant"], ["warrior", `Menim Döyüşçüm [${p.level}]`, "/warrior"], ["bag", `Eşya Çantası (${bagCount}/${bagCapacity})`, "/bag"], ["forge", "Demirçixana", "/blacksmith"], ["bonus", freeBonus(p as never) > 0 ? `Güc Bonusları (+${freeBonus(p as never)})` : "Güc Bonusları", "/bonus"], ["settings", "Şexsi Ayarlar", "/settings"]],
    [["city", "Menim Şeherim"], ["vip", "Vip istifadəçi ol", "/vip"], ["shop", "Merkezi Dükan", "/shop"], ["auction", `Auksion (${lots})`, "/auction"], ["bank", "Bank Xidmetleri", "/bank"]],
    [["clan", `Klanlar (${clans.length})`, "/clans"], ["ranking", "Top Reyting", "/ranking"], ["admin", "İdare heyeti", "/staff"], ["rules", "Melumat ve Qaydalar", "/help"], ...(isAdmin ? [["settings", "Admin panel", "/admin"]] : [])],
  ];
  return <GameShell userId={user.id}><ZombieInvitations userId={user.id} />{groups.map((group, i) => <div key={i} className="game-menu-group"><div className="wap-divider" />{group.map(([icon, label, to]) => <GameRow key={label} icon={a[icon as keyof typeof a]}>{to === "/clans" ? <Link to="/clans">{label}</Link> : to === "/castles" ? <Link to="/castles">{label}</Link> : to === "/vip" ? <Link to="/vip">{label}</Link> : to === "/ranking" ? <Link to="/ranking">{label}</Link> : to === "/blacksmith" ? <Link to="/blacksmith">{label}</Link> : to === "/brilliant" ? <Link to="/brilliant">{label}</Link> : to === "/help" ? <Link to="/help">{label}</Link> : to === "/forum" ? <Link to="/forum">{label}</Link> : to === "/settings" ? <Link to="/settings">{label}</Link> : to === "/online" ? <Link to="/online">{label}</Link> : to === "/chat" ? <Link to="/chat">{label}</Link> : to === "/warrior" ? <Link to="/warrior">{label}</Link> : to === "/bag" ? <Link to="/bag">{label}</Link> : to === "/shop" ? <Link to="/shop">{label}</Link> : to === "/bank" ? <Link to="/bank">{label}</Link> : to === "/bonus" ? <Link to="/bonus">{label}</Link> : to === "/staff" ? <Link to="/staff">{label}</Link> : to === "/admin" ? <Link to="/admin">{label}</Link> : to === "/arena" ? <Link to="/arena">{label}</Link> : to === "/auction" ? <Link to="/auction">{label}</Link> : to === "/mobs" ? <Link to="/mobs">{label}</Link> : <Button variant="ghost" className="game-menu-button" onClick={() => toast("Bu bölmə hələ hazır deyil")}>{label}</Button>}</GameRow>)}</div>)}</GameShell>;
}