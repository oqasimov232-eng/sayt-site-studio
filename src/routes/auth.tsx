import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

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

function Choice<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map(([v, l]) => (
        <Button key={v} type="button" variant={value === v ? "default" : "secondary"} onClick={() => onChange(v)}>
          {l}
        </Button>
      ))}
    </div>
  );
}

function AuthPage() {
  const { mode } = Route.useSearch();
  const loginEmail = (l: string) => `${l.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, (c) => "x" + c.charCodeAt(0))}@qanli.local`;
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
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
        else setSent(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Xəta baş verdi");
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <main className="mx-auto max-w-md px-5 py-16 text-center">
        <div className="panel p-6">
          <h1 className="text-2xl text-accent">Emailinizi yoxlayın</h1>
          <p className="mt-3 text-muted-foreground">
            {f.email} ünvanına təsdiq linki göndərdik. Linkə basdıqdan sonra oyuna daxil olacaqsınız.
          </p>
        </div>
      </main>
    );

  const reg = mode === "register";
  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <Link to="/" className="font-display text-3xl text-primary">Qanlı Əfsanə</Link>
      <form onSubmit={submit} className="panel mt-5 flex flex-col gap-4 p-5">
        <h1 className="text-2xl">{reg ? "Qeydiyyat" : "Giriş"}</h1>
        <div className="space-y-1.5"><Label>Loqin</Label><Input required maxLength={15} value={f.login} onChange={set("login")} /></div>
        <div className="space-y-1.5"><Label>Parol</Label><Input required type="password" minLength={6} maxLength={20} value={f.password} onChange={set("password")} /></div>
        {reg && (
          <>
            <div className="space-y-1.5"><Label>Ad</Label><Input maxLength={15} value={f.name} onChange={set("name")} /></div>
            <div className="space-y-1.5"><Label>Cins</Label>
              <Choice value={f.gender} onChange={(gender) => setF({ ...f, gender })} options={[["kisi", "Kişi"], ["xanim", "Xanım"]]} />
            </div>
            <div className="space-y-1.5"><Label>Oyunda mövqeyi</Label>
              <Choice value={f.side} onChange={(side) => setF({ ...f, side })} options={[["insan", "İnsan"], ["vampir", "Vampir"]]} />
            </div>
            <div className="space-y-1.5"><Label>Haqqında</Label><Textarea maxLength={200} value={f.about} onChange={set("about")} /></div>
            <div className="space-y-1.5"><Label>Dəvət edən (nick, istəyə bağlı)</Label><Input maxLength={15} value={f.referrer} onChange={set("referrer")} /></div>
          </>
        )}
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Gözləyin..." : reg ? "Qeydiyyatdan keç" : "Daxil ol"}</Button>
        <Link to="/auth" search={{ mode: reg ? "login" : "register" }} className="text-center text-sm text-accent">
          {reg ? "Hesabın var? Daxil ol" : "Hesabın yoxdur? Qeydiyyat"}
        </Link>
      </form>
    </main>
  );
}
