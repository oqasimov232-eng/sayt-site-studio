import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import androidApp from "@/assets/clan-android.apk.asset.json";

export function AppInstall() {
  const [inAndroidApp, setInAndroidApp] = useState(false);

  useEffect(() => {
    setInAndroidApp(/ClanAndroid\//.test(navigator.userAgent));
  }, []);

  if (inAndroidApp) return null;
  return (
    <div className="wap-app-install">
      <img src="/app-icons/clan-192.png" width="56" height="56" alt="CLAN.AZ tətbiq nişanı" loading="lazy" />
      <div className="wap-app-install-body">
        <strong>Qanlı Əfsanə həmişə yanında!</strong>
        <Button asChild variant="default" className="wap-install-button">
          <a href={androidApp.url} download="clan.az.apk" type="application/vnd.android.package-archive">
            <Download aria-hidden="true" /> Android tətbiqini yüklə (.apk)
          </a>
        </Button>
        <span>Android 6.0 və yuxarı · İnternet tələb olunur</span>
      </div>
    </div>
  );
}