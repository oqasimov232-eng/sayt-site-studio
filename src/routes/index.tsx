import { ClientOnly, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CLAN.AZ — Qanlı Əfsanə onlayn RPG" },
      { name: "description", content: "İnsanlar və Vampirlər. Daxil ol və döyüşə başla." },
      { property: "og:title", content: "CLAN.AZ — Qanlı Əfsanə onlayn RPG" },
      { property: "og:description", content: "İnsanlar və Vampirlər. Daxil ol və döyüşə başla." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return <ClientOnly fallback={<WapShell><WapTitle>[QANLI EFSANE]</WapTitle></WapShell>}><SessionEntry /></ClientOnly>;
}

function SessionEntry() {
  const navigate = useNavigate();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    let live = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!live) return;
      if (data.session) void navigate({ to: "/game", replace: true });
      else setChecked(true);
    }).catch(() => { if (live) setChecked(true); });
    return () => { live = false; };
  }, [navigate]);
  return checked ? <LoginForm /> : <WapShell><WapTitle>[QANLI EFSANE]</WapTitle></WapShell>;
}

function LoginForm() {
  const navigate = useNavigate();
  const t = useT();
  const [login, setLogin] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const soon = () => toast(t("Tezliklə əlavə olunacaq"));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: await resolveLoginEmail(login), password: pass });
      if (error) throw new Error(t("Loqin və ya parol yanlışdır"));
      await navigate({ to: "/game" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Giriş alınmadı. Yenidən cəhd edin.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WapShell>
      <LanguageSwitch className="wap-language" />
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
    </WapShell>
  );
}
