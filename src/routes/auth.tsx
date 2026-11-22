import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { loginEmail } from "@/lib/login-email";
import { WapShell, WapTitle } from "@/components/wap";
import { Button } from "@/components/ui/button";
import swords from "@/assets/swords-exact.png.asset.json";
import { validateRegistration } from "@/lib/registration";
import { checkGameEntry, issueRegistrationCode, reserveRegistration } from "@/lib/game-ban.functions";
import { getGameDeviceId } from "@/lib/access-metadata";
import { matchesRegistrationCode } from "@/lib/registration-code";
import { RotateCw } from "lucide-react";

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
  const issueCode = useServerFn(issueRegistrationCode);
  const [challenge, setChallenge] = useState<{ id: string; code: string } | null>(null);
  const [code, setCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [f, setF] = useState({
    login: "", password: "", name: "", about: "", referrer: "",
    gender: "kisi" as "kisi" | "xanim", side: "insan" as "insan" | "vampir",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function refreshCode() {
    if (busy || codeBusy) return;
    setCodeBusy(true);
    try {
      setChallenge(await issueCode({ data: { deviceId: getGameDeviceId() } }));
      setCode("");
      setMessage("");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Yoxlama kodu açılmadı.");
    } finally { setCodeBusy(false); }
  }

  useEffect(() => {
    let active = true;
    issueCode({ data: { deviceId: getGameDeviceId() } })
      .then((value) => { if (active) setChallenge(value); })
      .catch((err: unknown) => { if (active) setMessage(err instanceof Error ? err.message : "Yoxlama kodu açılmadı."); });
    return () => { active = false; };
  }, [issueCode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    let reserved = false;
    try {
      {
        const validation = validateRegistration(f.login, f.password);
        if (validation) throw new Error(validation);
        if (!challenge) throw new Error("Yoxlama kodunu yeniləyin.");
        if (!matchesRegistrationCode(code, challenge.code)) throw new Error("Kod düzgün deyil. Aşağıdakı 4 rəqəmi daxil edin.");
        await entry({ data: { deviceId: getGameDeviceId() } });
        const { data: ok, error: availabilityError } = await supabase.rpc("login_available", { _login: f.login.trim() });
        if (availabilityError) throw new Error("Loqini yoxlamaq mümkün olmadı. Yenidən cəhd edin.");
        if (ok === false) throw new Error("Bu loqin artıq tutulub");
        await reserve({ data: { deviceId: getGameDeviceId(), challengeId: challenge.id, code } });
        reserved = true;
        const { data, error } = await supabase.auth.signUp({
          email: loginEmail(f.login),
          password: f.password,
          options: {
            emailRedirectTo: `${window.location.origin}/game`,
            data: { login: f.login.trim(), name: f.name, gender: f.gender, about: f.about, side: f.side, referrer: f.referrer, registration_device: getGameDeviceId(), registration_challenge: challenge.id },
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
      if (reserved) {
        try {
          setChallenge(await issueCode({ data: { deviceId: getGameDeviceId() } }));
          setCode("");
        } catch { setChallenge(null); }
      }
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
        <label htmlFor="register-code" className="mt-3">Kodu daxil edin:</label>
        <input id="register-code" className="wap-input" inputMode="numeric" autoComplete="off" required pattern="[0-9]{4}" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        <div className="flex items-center gap-2">
          <output aria-label="Yoxlama kodu" className="wap-verification-code">{challenge?.code ?? "— — — —"}</output>
          <Button type="button" variant="ghost" size="icon" title="Kodu yenilə" aria-label="Kodu yenilə" aria-busy={codeBusy} disabled={busy || codeBusy} onClick={refreshCode}><RotateCw className={codeBusy ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"} /></Button>
        </div>
        {message && <p role="alert" className="wap-error">{message}</p>}
        <Button type="submit" variant="wap" className="wap-register-submit" disabled={busy || !challenge || codeBusy}>{busy ? "Gözləyin..." : "Qeyd OL"}</Button>
      </form>
      <div className="wap-back"><Link to="/">CLAN.AZ</Link></div>
    </WapShell>
  );
}
