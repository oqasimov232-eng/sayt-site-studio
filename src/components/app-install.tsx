import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function AppInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);
  const [iphone, setIphone] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const ios = navigator as Navigator & { standalone?: boolean };
    const sync = () => setInstalled(standalone.matches || ios.standalone === true);
    sync();
    setIphone(/iPhone|iPad|iPod/.test(navigator.userAgent));
    const available = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const complete = () => { setInstalled(true); setPrompt(null); setHelp(false); };
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", complete);
    standalone.addEventListener("change", sync);
    return () => {
      window.removeEventListener("beforeinstallprompt", available);
      window.removeEventListener("appinstalled", complete);
      standalone.removeEventListener("change", sync);
    };
  }, []);

  async function install() {
    if (!prompt) { setHelp(true); return; }
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") setHelp(false);
    } catch { setHelp(true); }
    setPrompt(null);
  }

  if (installed) return null;
  return (
    <div className="wap-app-install">
      <img src="/app-icons/clan-192.png" width="56" height="56" alt="CLAN.AZ tətbiq nişanı" loading="lazy" />
      <div className="wap-app-install-body">
        <strong>Qanlı Əfsanə həmişə yanında!</strong>
        <Button type="button" variant="default" className="wap-install-button" onClick={() => void install()}>
          <Download aria-hidden="true" /> Tətbiqi telefona yüklə
        </Button>
      </div>
      {help && <div className="wap-install-help" role="status">
        <Button type="button" variant="ghost" size="icon" aria-label="Bağla" onClick={() => setHelp(false)}><X /></Button>
        {iphone
          ? "Safari-də clan.az-ı açın → Paylaş → Əsas ekrana əlavə et."
          : "Telefonun brauzerində clan.az-ı açın → ⋮ menyusu → Tətbiqi quraşdır və ya Əsas ekrana əlavə et."}
      </div>}
    </div>
  );
}