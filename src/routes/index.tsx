import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { loginEmail } from "@/lib/login-email";
import { WapMenu, WapShell, WapTitle } from "@/components/wap";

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
  const soon = () => toast("Tezliklə əlavə olunacaq");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(login), password: pass });
    setBusy(false);
    if (error) {
      toast.error("Loqin və ya parol yanlışdır");
      return;
    }
    navigate({ to: "/game" });
  }

  return (
    <WapShell>
      <WapTitle>[QANLI ƏFSANƏ]</WapTitle>
      <form onSubmit={submit} className="mx-auto flex max-w-sm flex-col items-center gap-1 px-4 pb-3 text-lg">
        <label>Login:</label>
        <input className="wap-input" required maxLength={15} value={login} onChange={(e) => setLogin(e.target.value)} />
        <label className="mt-2">Parol:</label>
        <input className="wap-input" required type="password" maxLength={20} value={pass} onChange={(e) => setPass(e.target.value)} />
        <button className="wap-btn mt-3 text-lg" disabled={busy}>{busy ? "Gözləyin..." : "Oyuna Daxil Ol"}</button>
      </form>
      <WapMenu items={[
        { icon: "🛡️", label: "Yeni Qeydiyyat", to: "/auth", search: { mode: "register" } },
        { icon: "💬", label: "Forum Müzakirə", onClick: soon },
        { icon: "📊", label: "Top Reyting", onClick: soon },
        { icon: "❓", label: "Şifrənin Bərpası", onClick: soon },
      ]} />
    </WapShell>
  );
}
