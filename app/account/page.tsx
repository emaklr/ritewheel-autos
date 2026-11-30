import { redirect } from "next/navigation";
import { AccountFeatureUnavailable } from "@/components/account-access";
import { getCurrentCustomer } from "@/lib/customer-auth";
import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  if (!isCustomerAuthFeatureEnabled()) return <AccountFeatureUnavailable />;
  const account = await getCurrentCustomer();
  redirect(account ? "/account/preferences" : "/account/sign-in");
}
