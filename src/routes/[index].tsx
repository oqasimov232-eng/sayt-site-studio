import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/index")({
  staticData: { sitemap: false },
  beforeLoad: () => { throw redirect({ to: "/", replace: true }); },
  head: () => ({ meta: [
    { title: "Oyuna giriş — CLAN.AZ" },
    { name: "description", content: "CLAN.AZ oyununa yadda saxlanılmış hesabla daxil ol." },
    { property: "og:title", content: "Oyuna giriş — CLAN.AZ" },
    { property: "og:description", content: "CLAN.AZ oyununa yadda saxlanılmış hesabla daxil ol." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});