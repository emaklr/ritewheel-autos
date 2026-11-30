import type { Metadata } from "next";
import { AccountFeatureUnavailable, AccountFormHeading } from "@/components/account-access";
import { CustomerForgotPasswordForm } from "@/components/customer-auth-forms";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Recover your password" };

export default function ForgotPasswordPage() {
  if (!isCustomerAuthFeatureEnabled()) return <AccountFeatureUnavailable />;
  return (
    <section className="account-auth-layout account-auth-layout-centered">
      <div className="account-auth-panel account-auth-panel-wide">
        <AccountFormHeading eyebrow="ACCOUNT RECOVERY" title="Reset your password" description="Enter the email address on your account. If it is eligible, we will send a secure reset link." />
        <CustomerForgotPasswordForm />
      </div>
    </section>
  );
}
