import { useQueryClient } from "@tanstack/react-query";
import { touchBrowserEntry } from "@/lib/browser-entry.functions";
import { browserEntryKey, getBrowserKey } from "@/lib/browser-entry";
import { ClientOnly, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { resolveLoginEmail } from "@/lib/login-email";
import { WapMenu, WapShell, WapTitle } from "@/components/wap";
import { Button } from "@/components/ui/button";
import { LanguageSwitch, useT } from "@/lib/i18n";
import registerIcon from "@/assets/register-exact.png.asset.json";
import forumIcon from "@/assets/forum-exact.png.asset.json";
import rankingIcon from "@/assets/ranking-exact.png.asset.json";
import aboutIcon from "@/assets/about-exact.png.asset.json";
import homeLogo from "@/assets/logo-1.png.asset.json";
import { EntryPlaceholder, SessionEntry } from "@/components/session-entry";
import { checkGameEntry } from "@/lib/game-ban.functions";
import { recordPlayerAccess } from "@/lib/player-access.functions";
import { getGameDeviceId } from "@/lib/access-metadata";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "CLAN.AZ — Qanlı Əfsanə | Onlayn WAP RPG Oyunu" },
      { name: "description", content: "CLAN.AZ — «Qanlı Əfsanə» onlayn WAP RPG oyunu. İnsanlar və Vampirlər, vəhşi canavarlarla döyüş, qorxulu qalalar, klanlar, auksion və PvP. Brauzerdə işləyir, qeydiyyat pulsuzdur." },
      { property: "og:title", content: "CLAN.AZ — Qanlı Əfsanə | Onlayn WAP RPG Oyunu" },
      { property: "og:description", content: "İnsanlar və Vampirlər dünyasında xarakterini yarat, canavarlarla və digər döyüşçülərlə vuruş, qalaları fəth et, klanını qur. Brauzerdə işləyən pulsuz onlayn RPG." },
      { property: "og:url", content: "https://clan.az/" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://clan.az/" }],
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "VideoGame",
        name: "CLAN.AZ — Qanlı Əfsanə",
        url: "https://clan.az/",
        description: "İnsanlar və Vampirlər dünyasında brauzerdə işləyən onlayn WAP RPG oyunu: canavar döyüşləri, qorxulu qalalar, klanlar, auksion və oyunculararası döyüş.",
        genre: ["MMORPG", "Text-based", "Strategy"],
        inLanguage: "az",
        playMode: "MultiPlayer",
        applicationCategory: "Game",
        operatingSystem: "Web browser",
        audience: { "@type": "PeopleAudience", suggestedMinAge: 13 },
        isAccessibleForFree: true,
      }),
    }],
  }),
  component: Index,
});

function Index() {
  return (
    <WapShell footer={false}>
      <ClientOnly fallback={<EntryPlaceholder />}><SessionEntry><LoginForm /></SessionEntry></ClientOnly>
    </WapShell>
  );
}

function LoginForm() {
  const navigate = useNavigate();
  const t = useT();
  const [login, setLogin] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const soon = () => toast(t("Tezliklə əlavə olunacaq"));
  const entry = useServerFn(checkGameEntry);
  const record = useServerFn(recordPlayerAccess);
  const touch = useServerFn(touchBrowserEntry);
  const cache = useQueryClient();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("ban") === "1") setMessage("Oyuna girişiniz qadağan edilib.");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const deviceId = getGameDeviceId();
      await entry({ data: { deviceId } });
      const { error } = await supabase.auth.signInWithPassword({ email: await resolveLoginEmail(login), password: pass });
      if (error) throw new Error(t("Loqin və ya parol yanlışdır"));
      const access = await record({ data: { deviceId } });
      if (access.blocked) {
        await supabase.auth.signOut({ scope: "local" });
        throw new Error("Oyuna girişiniz qadağan edilib.");
      }
      // Seed the warning before the menu opens; a failed check never blocks sign-in.
      const uid = (await supabase.auth.getSession()).data.session?.user.id;
      const [, seen] = await Promise.allSettled([supabase.rpc("player_heartbeat"), touch({ data: { key: getBrowserKey(), confirm: false } })]);
      if (uid && seen.status === "fulfilled") cache.setQueryData(browserEntryKey(uid), seen.value);
      await navigate({ to: "/game" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Giriş alınmadı. Yenidən cəhd edin.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <LanguageSwitch className="wap-language" />
      <img src={homeLogo.url} alt="CLAN.AZ" className="wap-home-logo" width="120" height="80" />
      <WapTitle>[QANLI EFSANE]</WapTitle>
      <form onSubmit={submit} className="wap-login-form">
        <label htmlFor="login">{t("Login:")}</label>
        <input id="login" autoComplete="username" className="wap-input" required maxLength={15} value={login} onChange={(e) => setLogin(e.target.value)} />
        <label htmlFor="password">{t("Parol:")}</label>
        <input id="password" autoComplete="current-password" className="wap-input" required type="password" maxLength={20} value={pass} onChange={(e) => setPass(e.target.value)} />
        {message && <p role="alert" className="wap-error">{message}</p>}
        <Button type="submit" variant="wap" disabled={busy}>{busy ? t("Gözləyin...") : t("Oyuna Daxil Ol")}</Button>
      </form>
      <WapMenu items={[
        { icon: registerIcon.url, label: t("Yeni Qeydiyyat"), to: "/auth", search: { mode: "register" } },
        { icon: forumIcon.url, label: t("Forum Muzakire"), to: "/forum" },
        { icon: rankingIcon.url, label: t("Top Reyting"), to: "/ranking" },
        { icon: aboutIcon.url, label: t("Şifrenin Berpası"), onClick: soon },
      ]} />
    </>
  );
}
