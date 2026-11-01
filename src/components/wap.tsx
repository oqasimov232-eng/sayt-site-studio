import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/logo-exact.png.asset.json";
import registerLogo from "@/assets/register-logo-exact.png.asset.json";

export function WapLogo({ registration = false }: { registration?: boolean }) {
  return (
    <div className="wap-header">
      <img className={registration ? "wap-register-logo" : "wap-logo"} src={registration ? registerLogo.url : logo.url} alt={registration ? "KLAN . AZ" : "KLANAZ.COM"} />
    </div>
  );
}

export function WapShell({ children, registration = false }: { children: ReactNode; registration?: boolean }) {
  return (
    <div className="wap-shell">
      <WapLogo registration={registration} />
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
      <span className="underline">Qanlı Efsanə-2012-2020<br />©klanaz.com</span>
      <hr />
    </footer>
  );
}

export type MenuItem = { icon: string; label: string; to?: string; search?: Record<string, string>; onClick?: () => void };

export function WapMenu({ items }: { items: MenuItem[] }) {
  return (
    <>
      <div className="wap-divider" />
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
      <div className="wap-divider" />
    </>
  );
}
