import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, onlineQuery, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";

export const Route = createFileRoute("/_authenticated/game")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(onlineQuery)]); },
  head: () => gameHead("Oyun menyusu", "KLAN.AZ döyüşçü menyusu, çat və onlayn oyunçular."), component: Game,
});
function Game() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: online } = useSuspenseQuery(onlineQuery);
  const groups = [
    [["ranking", "Günün liderləri"], ["online", `Hal-hazırda Online (${online.length})`, "/online"], ["arena", "Arena"], ["group", "Qrup Döyüşləri"], ["group", "Klan Döyüşləri"], ["chat", "Çat Söhbət", "/chat"], ["forum", "Forum Müzakire", "/forum"]],
    [["task", "Günün Tapşırıqları (6)"], ["castle", "Qorxulu Qalalar"], ["mob", "Vəhşi Moblar"]],
    [["diamond", "Brilliant Hesabını artır"], ["warrior", `Menim Döyüşçüm [${p.level}]`, "/warrior"], ["bag", "Eşya Çantası", "/bag"], ["forge", "Demirçixana"], ["bonus", "Güc Bonusları"], ["settings", "Şexsi Ayarlar", "/settings"]],
    [["city", "Menim Şeherim"], ["vip", "Vip istifadəçi ol"], ["shop", "Merkezi Dükan", "/shop"], ["auction", "Auksion (0)"], ["bank", "Bank Xidmetleri"]],
    [["clan", "Klanlar (0)"], ["ranking", "Top Reyting"], ["admin", "İdare heyeti", "/admin"], ["rules", "Melumat ve Qaydalar", "/help"]],
  ];
  return <GameShell userId={user.id}>{groups.map((group, i) => <div key={i}><div className="wap-divider" />{group.map(([icon, label, to]) => <GameRow key={label} icon={a[icon as keyof typeof a]}>{to === "/help" ? <Link to="/help">{label}</Link> : to === "/forum" ? <Link to="/forum">{label}</Link> : to === "/settings" ? <Link to="/settings">{label}</Link> : to === "/online" ? <Link to="/online">{label}</Link> : to === "/chat" ? <Link to="/chat">{label}</Link> : to === "/warrior" ? <Link to="/warrior">{label}</Link> : to === "/bag" ? <Link to="/bag">{label}</Link> : to === "/shop" ? <Link to="/shop">{label}</Link> : to === "/admin" ? <Link to="/admin">{label}</Link> : <Button variant="ghost" className="game-menu-button" onClick={() => toast("Bu bölmə hələ hazır deyil")}>{label}</Button>}</GameRow>)}</div>)}</GameShell>;
}