import { Link } from "@tanstack/react-router";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/clan-winter-logo.png.asset.json";
import registerLogo from "@/assets/clan-register-logo.png.asset.json";
import { AppInstall } from "@/components/app-install";

export function useLinkPress() {
  const clearPress = (event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.querySelectorAll("[data-pressed]").forEach((link) => link.removeAttribute("data-pressed"));
  };
  return {
    onPointerDownCapture: (event: ReactPointerEvent<HTMLElement>) => {
      clearPress(event);
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a, button");
      if (link && event.currentTarget.contains(link)) link.setAttribute("data-pressed", "true");
    },
    onPointerUpCapture: clearPress,
    onPointerCancelCapture: clearPress,
    onPointerLeave: clearPress,
  };
}

export function WapLogo({ registration = false }: { registration?: boolean }) {
  return (
    <div className="wap-header">
      <img className={registration ? "wap-register-logo" : "wap-logo"} src={registration ? registerLogo.url : logo.url} alt="CLAN.AZ" />
    </div>
  );
}

export function WapShell({ children, registration = false, logo: showLogo = true, footer = true }: { children: ReactNode; registration?: boolean; logo?: boolean; footer?: boolean }) {
  return (
    <div className="wap-shell">
      {showLogo && <WapLogo registration={registration} />}
      {children}
      {footer && !registration && <WapFooter />}
    </div>
  );
}

export function WapTitle({ children }: { children: ReactNode }) {
  return <div className="wap-title">{children}</div>;
}

export function WapSeoText() {
  return (
    <section className="wap-seo">
      <h2>CLAN.AZ — Qanlı Əfsanə: Onlayn WAP RPG Oyunu</h2>
      <p>CLAN.AZ — «Qanlı Əfsanə» onlayn WAP RPG oyunudur. Oyun birbaşa brauzerdə işləyir: heç nə yükləmək lazım deyil. İstənilən telefon, planshet və ya kompüterdən daxil olub dərhal oynamaq olur.</p>
      <p>Oyun dünyası iki tərəfə bölünüb: İnsanlar və Vampirlər. Xarakterini yaradıb tərəfini seçir, vəhşi canavarlarla döyüşür, təcrübə və qızıl qazanır, səviyyə qaldırır və güclü əşyalar yığırsan. Hər səviyyədə güc bonusları açılır — zərbə, müdafiə, can və sürət parametrlərini özün bölüşdürürsən.</p>
      <p>Oyunda onlarla canavar, beş qorxulu qala (İşıq Qalası, Böyük Qala, Zombi Qalası, VIP Qalası, Ejdəha Qalası), oyunculararası döyüş, klan müharibələri, auksion, bank, dəmirçixana, məcun və almaz sistemi var. Klanını qurub üzv yığa, klan çatında danışa, klan bayrağı seçə bilərsən.</p>
      <p>İqtisadiyyat tam işləyir: qızıl ilə əşya alıb-satır, auksionda hərraca qoyur, bankda saxlayırsan. Brilliant ilə enerji, avatar, eşya çantasının tutumu və VIP statusu alınır.</p>
      <p>CLAN.AZ köhnə WAP brauzer oyunlarının ruhunda hazırlanıb: yüngüldür, tez açılır və zəif internetdə belə işləyir. Qeydiyyat pulsuzdur — nik və şifrə seç, tərəfini təyin et və Qanlı Əfsanəyə qoşul.</p>
    </section>
  );
}

export function WapFooter() {
  return (
    <footer className="wap-footer">
      <AppInstall />
      <span>CLAN.AZ — Qanlı Əfsanə<br />Mobil WAP və WEB üçün mətn əsaslı onlayn RPG oyunu: döyüş, klan, auksion və dostluq bir arada.<br />© CLAN.AZ {new Date().getFullYear()}</span>
      <div><Link to="/agreement" className="agreement-footer-link">Razılıq</Link></div>
      <hr />
    </footer>
  );
}

export type MenuItem = { icon: string; label: string; to?: string; search?: Record<string, string>; onClick?: () => void };

export function WapMenu({ items }: { items: MenuItem[] }) {
  const press = useLinkPress();
  return (
    <>
      <div className="wap-divider" />
      <div {...press}>
        <ul>
          {items.map((m) => {
            const inner = (<><img src={m.icon} alt="" /><span>{m.label}</span></>);
            const cls = "wap-menu-link";
            return (
              <li key={m.label} className="wap-dots">
                {m.to ? (
                  <Link to={m.to} search={m.search as never} className={cls}>{inner}</Link>
                ) : (
                  <Button variant="ghost" type="button" onClick={m.onClick} className={cls}>{inner}</Button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="wap-divider" />
    </>
  );
}
