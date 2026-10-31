import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { loginEmail } from "@/lib/login-email";
import { WapShell, WapTitle } from "@/components/wap";

type Mode = "login" | "register";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode: Mode } => ({
    mode: s["mode"] === "register" ? "register" : "login",
  }),
  head: () => ({
    meta: [
      { title: "Giriş və Qeydiyyat — Qanlı Əfsanə" },
      { name: "description", content: "Qanlı Əfsanə oyununa daxil ol və ya yeni döyüşçü yarat." },
      { property: "og:title", content: "Giriş və Qeydiyyat — Qanlı Əfsanə" },
      { property: "og:description", content: "Qanlı Əfsanə oyununa daxil ol və ya yeni döyüşçü yarat." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    login: "", password: "", name: "", email: "", about: "", referrer: "",
    gender: "kisi" as "kisi" | "xanim", side: "insan" as "insan" | "vampir",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(f.login), password: f.password });
        if (error) throw new Error("Loqin və ya parol yanlışdır");
        if (error) throw error;
        navigate({ to: "/game" });
      } else {
        if (!/^[A-Za-z0-9_*.-]{3,15}$/.test(f.login)) throw new Error("Loqin 3-15 simvol olmalıdır (hərf, rəqəm, _ * . -)");
        const { data: ok } = await supabase.rpc("login_available", { _login: f.login });
        if (ok === false) throw new Error("Bu loqin artıq tutulub");
        const { data, error } = await supabase.auth.signUp({
          email: loginEmail(f.login),
          password: f.password,
          options: {
            emailRedirectTo: `${window.location.origin}/game`,
            data: { login: f.login, name: f.name, gender: f.gender, about: f.about, side: f.side, referrer: f.referrer },
          },
        });
        if (error) throw error;
        if (data.session) navigate({ to: "/game" });
        else navigate({ to: "/" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Xəta baş verdi");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WapShell>
      <div className="py-3 text-center text-7xl">⚔️</div>
      <WapTitle>Yeni Qeydiyyat</WapTitle>
      <hr className="mt-6 border-muted-foreground/40" />
      <form onSubmit={submit} className="flex max-w-sm flex-col gap-1 pb-4 text-lg">
        <label>*Loqin:</label>
        <input className="wap-input" required maxLength={15} value={f.login} onChange={set("login")} />
        <label className="mt-2">*Parol:</label>
        <input className="wap-input" required type="password" minLength={6} maxLength={20} value={f.password} onChange={set("password")} />
        <label className="mt-2">*Adınız:</label>
        <input className="wap-input" required maxLength={15} value={f.name} onChange={set("name")} />
        <label className="mt-2">*Cinsiniz:</label>
        <select className="wap-input max-w-48 rounded-none" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value as "kisi" | "xanim" })}>
          <option value="kisi">Kişi</option><option value="xanim">Xanım</option>
        </select>
        <label className="mt-1">*Haqqınızda:</label>
        <input className="wap-input" required maxLength={200} value={f.about} onChange={set("about")} />
        <label className="mt-6">Sizi dəvət edən şəxsin niki:</label>
        <i className="text-base text-muted-foreground">İstifadəçi niki dəqiq yazılmalı<br />Əks halda bu xananı boş buraxın!</i>
        <input className="wap-input" maxLength={15} value={f.referrer} onChange={set("referrer")} />
        <label className="mt-2 font-bold">*Oyunda mövqeyiniz:</label>
        <select className="wap-input max-w-48 rounded-none" value={f.side} onChange={(e) => setF({ ...f, side: e.target.value as "insan" | "vampir" })}>
          <option value="insan">İnsan</option><option value="vampir">Vampir</option>
        </select>
        <button className="wap-btn mt-6 self-start text-lg" disabled={busy}>{busy ? "Gözləyin..." : "Qeyd OL"}</button>
      </form>
    </WapShell>
  );
}
