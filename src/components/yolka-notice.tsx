import { useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { yolkaAssets } from "@/lib/yolka-assets";
import { markYolkaNoticeRead, subscribeYolkaNotice, yolkaNoticeHidden } from "@/lib/yolka-notice";
import { YOLKA_DROP_PERCENT, YOLKA_END_TEXT } from "@/lib/yolka-rules";

/** Menu announcement of the New Year event; disappears for the player after "Oxudum". */
export function YolkaNotice({ userId }: { userId: string }) {
  const hidden = useSyncExternalStore(subscribeYolkaNotice, () => yolkaNoticeHidden(userId), () => true);
  if (hidden) return null;
  return <section className="yolka-notice" aria-label="Yeni il yeniliyi">
    <img src={yolkaAssets.santa} alt="Şaxta Baba" width={74} height={80} />
    <p><b>Yeni iliniz mübarək, igid döyüşçülər!</b> Şaxta Baba CLAN.AZ-a gəldi və <Link to="/yolka">Yeni İl Yolkası</Link>nı qurdu. Öz səviyyənizə bərabər və ya yuxarı moblara qalib gəldikcə {YOLKA_DROP_PERCENT}% ehtimalla bayram bəzəyi qazanırsınız: Qırmızı Şar, Qızıl Zəng, Bayram Şirniyyatı, Qar Dənəsi və Sehrli Ulduz. Bəzəkləri yolka səhifəsində Şaxta Babaya təhvil verin — hər bəzək 1 xaldır və adınız yolkada taca doğru qalxır. <b>{YOLKA_END_TEXT}</b>-da ilk 10 yer bayram hədiyyəsi alır: 1-ci yerə 1 həftəlik VIP və 10 000 000 Qızıl, 2-ci yerə 3 Yaşıl Almaz, 3-cü yerə 3 Qara Almaz, 2–4-cü yerlərə 2 000 000 Qızıl, ilk onluğun hamısına səviyyəsinin 10% Təcrübəsi. Bayramınız şən, qənimətiniz bol olsun!</p>
    <Button variant="ghost" className="game-text-link yolka-notice-read" onClick={() => markYolkaNoticeRead(userId)}>✔ Oxudum</Button>
  </section>;
}
