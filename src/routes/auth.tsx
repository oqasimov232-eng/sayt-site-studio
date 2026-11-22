import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { loginEmail } from "@/lib/login-email";
import { WapShell, WapTitle } from "@/components/wap";
import { Button } from "@/components/ui/button";
import swords from "@/assets/swords-exact.png.asset.json";
import { validateRegistration } from "@/lib/registration";
import { checkGameEntry, reserveRegistration } from "@/lib/game-ban.functions";
import { getGameDeviceId } from "@/lib/access-metadata";

type Mode = "login" | "register";

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>): { mode: Mode } => ({
    mode: s["mode"] === "register" ? "register" : "login",
  }),
  head: () => ({
    meta: [
      { title: "Giriş və Qeydiyyat — Qanlı Əfsanə" },
      { name: "description", content: "Qanlı Əfsanə oyununa daxil ol və ya yeni döyüşçü yarat." },
      { property: "og:title", content: "Giriş və Qeydiyyat — Qanlı Əfsanə" },
      { property: "og:description", content: "Qanlı Əfsanə oyununa daxil ol və ya yeni döyüşçü yarat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const entry = useServerFn(checkGameEntry);
  const reserve = useServerFn(reserveRegistration);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [f, setF] = useState({
    login: "", password: "", name: "", about: "", referrer: "",
    gender: "kisi" as "kisi" | "xanim", side: "insan" as "insan" | "vampir",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      {
        const validation = validateRegistration(f.login, f.password);
        if (validation) throw new Error(validation);
        await entry({ data: { deviceId: getGameDeviceId() } });
        const { data: ok, error: availabilityError } = await supabase.rpc("login_available", { _login: f.login.trim() });
        if (availabilityError) throw new Error("Loqini yoxlamaq mümkün olmadı. Yenidən cəhd edin.");
        if (ok === false) throw new Error("Bu loqin artıq tutulub");
        await reserve({ data: { deviceId: getGameDeviceId() } });
        const { data, error } = await supabase.auth.signUp({
          email: loginEmail(f.login),
          password: f.password,
          options: {
            emailRedirectTo: `${window.location.origin}/game`,
            data: { login: f.login.trim(), name: f.name, gender: f.gender, about: f.about, side: f.side, referrer: f.referrer },
          },
        });
        if (error) throw error;
        if (!data.session) {
          const { error: signInError } = await supabase.auth.signInWithPassword({ email: loginEmail(f.login), password: f.password });
          if (signInError) throw new Error("Hesab yaradıldı, amma giriş alınmadı. Ana səhifədən loqin və parolla daxil olun.");
        }
        await navigate({ to: "/game" });
      }
    } catch (err) {
      const text = err instanceof Error ? err.message : "Xəta baş verdi";
      setMessage(text);
      toast.error(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <WapShell registration>
      <div className="wap-swords"><img src={swords.url} alt="" /></div>
      <WapTitle>Yeni Qeydiyyat</WapTitle>
      <hr className="wap-registration-rule" />
      <form onSubmit={submit} className="wap-registration-form">
        <label htmlFor="register-login">*Loqin:</label>
        <input id="register-login" autoComplete="username" className="wap-input" required maxLength={15} value={f.login} onChange={set("login")} />
        <label htmlFor="register-password">*Parol:</label>
        <input id="register-password" autoComplete="new-password" className="wap-input" required type="password" minLength={6} maxLength={20} value={f.password} onChange={set("password")} />
        <label htmlFor="register-name">*Adınız:</label>
        <input id="register-name" className="wap-input" required maxLength={15} value={f.name} onChange={set("name")} />
        <label htmlFor="register-gender">*Cinsiniz:</label>
        <select id="register-gender" className="wap-select" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value as "kisi" | "xanim" })}>
          <option value="kisi">Kişi</option><option value="xanim">Xanım</option>
        </select>
        <label htmlFor="register-about">*Haqqınızda:</label>
        <input id="register-about" className="wap-input" required maxLength={200} value={f.about} onChange={set("about")} />
        <label htmlFor="register-referrer" className="wap-referrer">Sizi devet eden şexsin niki:</label>
        <i className="wap-note">İstifadeçi niki deqiq yazılmalı<br />Eks halda bu xananı boş buraxın!</i>
        <input id="register-referrer" className="wap-input" maxLength={15} value={f.referrer} onChange={set("referrer")} />
        <label htmlFor="register-side" className="font-bold">*Oyunda mövgeyiniz:</label>
        <select id="register-side" className="wap-select" value={f.side} onChange={(e) => setF({ ...f, side: e.target.value as "insan" | "vampir" })}>
          <option value="insan">İnsan</option><option value="vampir">Vampir</option>
        </select>
        {message && <p role="alert" className="wap-error">{message}</p>}
        <Button type="submit" variant="wap" className="wap-register-submit" disabled={busy}>{busy ? "Gözləyin..." : "Qeyd OL"}</Button>
      </form>
      <div className="wap-back"><Link to="/">CLAN.AZ</Link></div>
    </WapShell>
  );
}
