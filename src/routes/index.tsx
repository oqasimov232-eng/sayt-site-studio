import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { resolveLoginEmail } from "@/lib/login-email";
import { WapMenu, WapShell, WapTitle } from "@/components/wap";
import { Button } from "@/components/ui/button";
import logo from "@/assets/klan-logo.png.asset.json";
import registerIcon from "@/assets/register-exact.png.asset.json";
import forumIcon from "@/assets/forum-exact.png.asset.json";
import rankingIcon from "@/assets/ranking-exact.png.asset.json";
import aboutIcon from "@/assets/about-exact.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Qanlı Əfsanə — mətn əsaslı onlayn RPG" },
      { name: "description", content: "İnsanlar və Vampirlər. Daxil ol və döyüşə başla." },
      { property: "og:title", content: "Qanlı Əfsanə — mətn əsaslı onlayn RPG" },
      { property: "og:description", content: "İnsanlar və Vampirlər. Daxil ol və döyüşə başla." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const [login, setLogin] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const soon = () => toast("Tezliklə əlavə olunacaq");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: await resolveLoginEmail(login), password: pass });
      if (error) throw new Error("Loqin və ya parol yanlışdır");
      await navigate({ to: "/game" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Giriş alınmadı. Yenidən cəhd edin.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WapShell>
      <div className="wap-language"><span className="underline">Türkce: </span><span className="underline">▧türkce</span></div>
      <div className="wap-home-logo"><img className="wap-logo" src={logo.url} alt="KLAN.AZ" /></div>
      <WapTitle>[QANLI EFSANE]</WapTitle>
      <form onSubmit={submit} className="wap-login-form">
        <label htmlFor="login">Login:</label>
        <input id="login" autoComplete="username" className="wap-input" required maxLength={15} value={login} onChange={(e) => setLogin(e.target.value)} />
        <label htmlFor="password">Parol:</label>
        <input id="password" autoComplete="current-password" className="wap-input" required type="password" maxLength={20} value={pass} onChange={(e) => setPass(e.target.value)} />
        {message && <p role="alert" className="wap-error">{message}</p>}
        <Button type="submit" variant="wap" disabled={busy}>{busy ? "Gözləyin..." : "Oyuna Daxil Ol"}</Button>
      </form>
      <WapMenu items={[
        { icon: registerIcon.url, label: "Yeni Qeydiyyat", to: "/auth", search: { mode: "register" } },
        { icon: forumIcon.url, label: "Forum Muzakire", onClick: soon },
        { icon: rankingIcon.url, label: "Top Reyting", onClick: soon },
        { icon: aboutIcon.url, label: "Şifrenin Berpası", onClick: soon },
      ]} />
    </WapShell>
  );
}
