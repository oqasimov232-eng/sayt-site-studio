import { Link } from "@tanstack/react-router";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/clan-horse-logo.png.asset.json";
import registerLogo from "@/assets/clan-register-logo.png.asset.json";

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

export function WapShell({ children, registration = false, logo: showLogo = true }: { children: ReactNode; registration?: boolean; logo?: boolean }) {
  return (
    <div className="wap-shell">
      {showLogo && <WapLogo registration={registration} />}
      {children}
      {!registration && <WapFooter />}
    </div>
  );
}

export function WapTitle({ children }: { children: ReactNode }) {
  return <div className="wap-title">{children}</div>;
}

export function WapFooter() {
  return (
    <footer className="wap-footer">
      <span>CLAN.AZ — Qanlı Əfsanə<br />Mobil WAP və WEB üçün mətn əsaslı onlayn RPG oyunu: döyüş, klan, auksion və dostluq bir arada.<br />© CLAN.AZ {new Date().getFullYear()}</span>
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
