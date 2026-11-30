import type { Metadata } from "next";
import { AccountFeatureUnavailable, AccountFormHeading } from "@/components/account-access";
import { CustomerResendVerificationForm } from "@/components/customer-resend-verification-form";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Resend verification email" };

export default function ResendVerificationPage() {
  if (!isCustomerAuthFeatureEnabled()) return <AccountFeatureUnavailable />;
  return (
    <section className="account-auth-layout account-auth-layout-centered">
      <div className="account-auth-panel account-auth-panel-wide">
        <AccountFormHeading eyebrow="EMAIL VERIFICATION" title="Send a new verification link" description="Enter the email address used to create your account. We will send a new link if it is eligible." />
        <CustomerResendVerificationForm />
      </div>
    </section>
  );
}
