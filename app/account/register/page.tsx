import type { Metadata } from "next";
import { AccountFeatureUnavailable, AccountFormHeading } from "@/components/account-access";
import { CustomerRegistrationForm } from "@/components/customer-auth-forms";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  if (!isCustomerAuthFeatureEnabled()) return <AccountFeatureUnavailable />;
  return (
    <section className="account-auth-layout account-auth-layout-centered">
      <div className="account-auth-panel account-auth-panel-wide">
        <AccountFormHeading eyebrow="START YOUR RITEWHEEL ACCOUNT" title="Create your account" description="Save vehicles, keep your preferences and pick up where you left off." />
        <CustomerRegistrationForm />
      </div>
    </section>
  );
}
