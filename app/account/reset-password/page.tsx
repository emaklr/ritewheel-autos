import type { Metadata } from "next";
import { AccountFeatureUnavailable, AccountFormHeading } from "@/components/account-access";
import { CustomerResetPasswordForm } from "@/components/customer-auth-forms";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  if (!isCustomerAuthFeatureEnabled()) return <AccountFeatureUnavailable />;
  const params = await searchParams;
  return (
    <section className="account-auth-layout account-auth-layout-centered">
      <div className="account-auth-panel account-auth-panel-wide">
        <AccountFormHeading eyebrow="ACCOUNT RECOVERY" title="Choose a new password" description="Create a new password for your Ritewheel account. You will need to sign in again afterwards." />
        <CustomerResetPasswordForm token={params.token ?? ""} />
      </div>
    </section>
  );
}
