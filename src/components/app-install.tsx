import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import androidApp from "@/assets/clan-android.apk.asset.json";

const apk = { href: androidApp.url, download: "clan.az.apk", type: "application/vnd.android.package-archive" };

export function AppInstall({ compact = false }: { compact?: boolean }) {
  const [inAndroidApp, setInAndroidApp] = useState(false);

  useEffect(() => {
    setInAndroidApp(/ClanAndroid\//.test(navigator.userAgent));
  }, []);

  if (inAndroidApp) return null;
  if (compact) return (
    <a {...apk} className="app-install-compact">
      <img src="/app-icons/clan-192.png" width="36" height="36" alt="" loading="lazy" />
      <span>CLAN.AZ tətbiqini yüklə<small>Android üçün · pulsuz</small></span>
    </a>
  );
  return (
    <div className="wap-app-install">
      <img src="/app-icons/clan-192.png" width="84" height="84" alt="CLAN.AZ tətbiq nişanı" loading="lazy" />
      <div className="wap-app-install-body">
        <strong>CLAN.AZ tətbiqi</strong>
        <span>Qanlı Əfsanə bir toxunuşla telefonunda</span>
        <Button asChild variant="default" className="wap-install-button">
          <a {...apk}>
            <Download aria-hidden="true" /> Tətbiqi yüklə
          </a>
        </Button>
        <small>Android 6.0 və yuxarı · İnternet tələb olunur</small>
      </div>
    </div>
  );
}
