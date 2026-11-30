import type { Metadata } from "next";
import { AccountFeatureUnavailable, AccountFormHeading } from "@/components/account-access";
import { CustomerSignInForm } from "@/components/customer-auth-forms";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

function safeNextPath(value: string | undefined): string {
  if (value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;
  return "/account/preferences";
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (!isCustomerAuthFeatureEnabled()) return <AccountFeatureUnavailable />;
  const params = await searchParams;
  return (
    <section className="account-auth-layout">
      <div className="account-auth-aside">
        <span className="eyebrow">WELCOME BACK</span>
        <h2>Your next great drive starts here.</h2>
        <p>Keep your shortlist, preferences and vehicle decisions together in one secure place.</p>
        <div className="account-auth-aside-mark" aria-hidden="true">R</div>
      </div>
      <div className="account-auth-panel">
        <AccountFormHeading eyebrow="CUSTOMER ACCOUNT" title="Sign in" description="Access your saved vehicles and personal vehicle preferences." />
        <CustomerSignInForm nextPath={safeNextPath(params.next)} />
      </div>
    </section>
  );
}
