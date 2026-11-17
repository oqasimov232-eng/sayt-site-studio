import { createFileRoute, Link } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";

export const Route = createFileRoute("/_authenticated/contact")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Adminlə əlaqə", "CLAN.AZ rəhbərliklə əlaqə məlumatları."),
  component: Contact,
});

function Contact() {
  const { user } = Route.useRouteContext();
  return <GameShell userId={user.id}><div className="game-information game-contact">
    <strong className="underline">Adminle elaqe</strong>
    <p>Adminlə əlaqə üçün <strong>Admin</strong> nikinə yazın.</p>
    <hr />
    <Link className="game-text-link" to="/help">Kömek</Link>
  </div></GameShell>;
}