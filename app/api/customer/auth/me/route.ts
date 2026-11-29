import { isCustomerAuthFeatureEnabled } from "@/lib/customer-auth-feature";
import { getCurrentCustomer } from "@/lib/customer-auth";
import { customerAuthJson } from "@/lib/customer-auth-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isCustomerAuthFeatureEnabled()) {
    return customerAuthJson(
      { error: "Customer accounts are temporarily unavailable." },
      503,
      { "Retry-After": "60" },
    );
  }

  try {
    const account = await getCurrentCustomer();
    if (!account) {
      return customerAuthJson({ authenticated: false }, 401);
    }

    return customerAuthJson({
      authenticated: true,
      customer: {
        id: account.customer.id,
        name: account.customer.name,
        email: account.email,
      },
    });
  } catch {
    console.error("Customer session could not be resolved.");
    return customerAuthJson(
      { error: "Customer session is temporarily unavailable." },
      503,
      { "Retry-After": "30" },
    );
  }
}
