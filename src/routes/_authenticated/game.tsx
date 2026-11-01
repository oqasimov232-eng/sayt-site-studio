import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

const profileQuery = (id: string) =>
  queryOptions({
    queryKey: ["profile", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/game")({
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => ({
    meta: [
      { title: "Mənim Döyüşçüm — Qanlı Əfsanə" },
      { name: "description", content: "Döyüşçünün parametrləri, təchizatı və oyun menyusu." },
      { property: "og:title", content: "Mənim Döyüşçüm — Qanlı Əfsanə" },
      { property: "og:description", content: "Döyüşçünün parametrləri, təchizatı və oyun menyusu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Game,
});

const expNeeded = (lvl: number) => 512 * lvl;

const equipment = [
  ["Dəbilqə", "Dəmir Dəbilqə [1]"], ["Sağ əl", "Dəmir Qılınc [1]"], ["Amulet", "Dəmir Amulet [1]"],
  ["Zireh", "Dəmir Zireh [1]"], ["Kəmər", "Dəmir Kəmər [1]"], ["Əlcək", "Dəmir Əlcək [1]"],
  ["Ayaqqabı", "Dəmir Ayaqqabı [1]"],
];

const menu = [
  "Arena", "Vəhşi Moblar", "Qorxulu Qalalar", "Qrup Döyüşləri", "Klan Döyüşləri", "Günün Tapşırıqları",
  "Çat", "Forum", "Eşya Çantası", "Dəmirçixana", "Güc Bonusları", "Mərkəzi Dükan", "Auksion",
  "Bank", "Mənim Şəhərim", "Klanlar", "Top Reyting", "Online oyunçular",
];

function Game() {
  const { user } = Route.useRouteContext();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const navigate = useNavigate();
  const need = expNeeded(p.level);

  const stats: [string, string | number][] = [
    ["Zərbə", `${p.damage_min}-${p.damage_max}`], ["Can", p.hp], ["Müdafiə", p.defense], ["Krit", p.crit],
    ["Anti-Krit", p.anti_crit], ["Uvorot", p.dodge], ["Anti-Uvorot", p.anti_dodge],
  ];

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-4">
      <header className="panel flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
        <span className="text-gold">🪙 {p.gold} qızıl</span>
        <span className="text-brilliant">💎 {p.brilliant} brilliant</span>
        <span className="text-energy">⚡ {p.energy} enerji</span>
      </header>

      <section className="panel space-y-3 p-4">
        <div className="flex items-baseline justify-between">
          <h1 className="text-2xl text-accent">{p.login} <span className="text-base text-muted-foreground">[{p.level}]</span></h1>
          <span className="text-sm text-muted-foreground">{p.side === "vampir" ? "🧛 Vampir" : "🛡️ İnsan"} · {p.rank}</span>
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
            <span>Təcrübə</span><span>{p.exp} ({need})</span>
          </div>
          <Progress value={(p.exp / need) * 100} />
        </div>
      </section>

      <section className="panel p-4">
        <h2 className="mb-2 text-lg">Döyüş parametrləri</h2>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {stats.map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-border py-1"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-muted-foreground">
          Qələbə {p.wins} · Məğlubiyyət {p.losses} · Heç-heçə {p.draws} · Cəmi {p.wins + p.losses + p.draws}
        </p>
      </section>

      <section className="panel p-4">
        <h2 className="mb-2 text-lg">Təchizat</h2>
        <ul className="space-y-1 text-sm">
          {equipment.map(([slot, item]) => (
            <li key={slot} className="flex justify-between"><span className="text-muted-foreground">{slot}</span><span>{item}</span></li>
          ))}
        </ul>
      </section>

      <section className="panel p-4">
        <h2 className="mb-2 text-lg">Menyu</h2>
        <div className="grid grid-cols-2 gap-2">
          {menu.map((m) => (
            <Button key={m} variant="secondary" onClick={() => toast("Tezliklə əlavə olunacaq")}>{m}</Button>
          ))}
        </div>
      </section>

      <Button
        variant="outline"
        className="w-full"
        onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/" }); }}
      >
        Çıxış
      </Button>
    </main>
  );
}
