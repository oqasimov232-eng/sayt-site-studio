import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export function WapLogo() {
  return (
    <div className="bg-[var(--wap-dark)] py-1 text-center">
      <span className="inline-block bg-background px-3 py-1 font-black tracking-tight text-[var(--wap-logo)] text-3xl" style={{ fontFamily: "Impact, 'Arial Black', sans-serif" }}>
        QANLI ƏFSANƏ
      </span>
    </div>
  );
}

export function WapShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl bg-background text-foreground">
      <WapLogo />
      {children}
      <WapFooter />
    </div>
  );
}

export function WapTitle({ children }: { children: ReactNode }) {
  return <div className="wap-pill mx-4 my-2 py-1 text-center text-lg font-bold">{children}</div>;
}

export function WapFooter() {
  return (
    <footer className="bg-[var(--wap-dark)] px-4 pb-6 pt-8 text-center text-sm">
      <span className="text-[var(--wap-pill)] underline">Qanlı Əfsanə-2012-2026</span>
      <hr className="mt-3 border-[var(--wap-pill)]" />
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
          const inner = (<><span className="w-7 text-center text-xl">{m.icon}</span><span>{m.label}</span></>);
          const cls = "flex w-full items-center gap-2 px-3 py-3 text-left text-lg font-bold text-primary";
          return (
            <li key={m.label} className="wap-dots">
              {m.to ? (
                <Link to={m.to} search={m.search as never} className={cls}>{inner}</Link>
              ) : (
                <button type="button" onClick={m.onClick} className={cls}>{inner}</button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="wap-divider" />
    </>
  );
}
