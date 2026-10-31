import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Qanlı Əfsanə — mətn əsaslı onlayn RPG" },
      { name: "description", content: "İnsanlar və Vampirlər. Qeydiyyatdan keç və döyüşə başla." },
      { property: "og:title", content: "Qanlı Əfsanə — mətn əsaslı onlayn RPG" },
      { property: "og:description", content: "İnsanlar və Vampirlər. Qeydiyyatdan keç və döyüşə başla." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="p-2 text-base leading-snug">
      <p className="mt-4">[QANLI ƏFSANƏ]</p>
      <Link to="/auth" search={{ mode: "login" }} className="text-primary underline">Daxil ol</Link>
      <br />
      <Link to="/auth" search={{ mode: "register" }} className="text-primary underline">Qeydiyyat</Link>
      <p className="mt-6 text-lg">Qanlı Əfsanə-2012-2026</p>
      <hr className="mt-2 border-border" />
    </main>
  );
}
