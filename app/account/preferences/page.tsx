import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountFeatureUnavailable } from "@/components/account-access";
import { CustomerAccountSecurity, CustomerVehiclePreferencesForm } from "@/components/customer-vehicle-preferences-form";
import { getCurrentCustomer } from "@/lib/customer-auth";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account preferences" };

export default async function AccountPreferencesPage() {
  if (!isCustomerAuthFeatureEnabled()) return <AccountFeatureUnavailable />;
  const account = await getCurrentCustomer();
  if (!account) redirect("/account/sign-in?next=/account/preferences");

  return (
    <div className="account-dashboard">
      <div className="account-dashboard-heading">
        <div>
          <span className="eyebrow">YOUR RITEWHEEL ACCOUNT</span>
          <h1>Account preferences</h1>
          <p>Make your vehicle search feel more like yours. Your saved settings stay under your account.</p>
        </div>
        <div className="account-profile-chip">
          <span className="account-avatar" aria-hidden="true">{account.customer.name.trim().charAt(0).toUpperCase()}</span>
          <span><strong>{account.customer.name}</strong><small>{account.email}</small></span>
        </div>
      </div>
      <CustomerVehiclePreferencesForm />
      <CustomerAccountSecurity />
    </div>
  );
}
