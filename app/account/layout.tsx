import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const dynamic = "force-dynamic";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader showConciergeLauncher={false} />
      <main className="account-shell">
        <div className="container">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}
