import type { Metadata } from "next";
import { AccountFeatureUnavailable, AccountFormHeading } from "@/components/account-access";
import { CustomerVerifyEmailStatus } from "@/components/customer-auth-forms";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  if (!isCustomerAuthFeatureEnabled()) return <AccountFeatureUnavailable />;
  const params = await searchParams;
  return (
    <section className="account-auth-layout account-auth-layout-centered">
      <div className="account-auth-panel account-auth-panel-wide">
        <AccountFormHeading eyebrow="EMAIL VERIFICATION" title="Confirm your email" description="We are checking the secure verification link associated with your account." />
        <CustomerVerifyEmailStatus token={params.token ?? ""} />
      </div>
    </section>
  );
}
