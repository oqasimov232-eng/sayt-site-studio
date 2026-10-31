import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Qanlı Əfsanə — İnsan və Vampir döyüşü" },
      { name: "description", content: "Qeydiyyatdan keç, tərəfini seç və döyüşə başla." },
      { property: "og:title", content: "Qanlı Əfsanə — İnsan və Vampir döyüşü" },
      { property: "og:description", content: "Qeydiyyatdan keç, tərəfini seç və döyüşə başla." },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-5 py-10 text-center">
      <h1 className="text-5xl font-bold text-primary">Qanlı Əfsanə</h1>
      <p className="text-muted-foreground">
        İnsanlar və Vampirlərin əbədi müharibəsi. Tərəfini seç, döyüşçünü gücləndir, klanını qur.
      </p>
      <div className="panel flex flex-col gap-3 p-5">
        <Button asChild size="lg">
          <Link to="/auth" search={{ mode: "login" }}>Giriş</Link>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <Link to="/auth" search={{ mode: "register" }}>Qeydiyyat</Link>
        </Button>
      </div>
    </main>
  );
}
