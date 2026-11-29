import "server-only";
import { isCustomerAuthFeatureReady } from "@/lib/customer-auth-feature-core";

/** Runtime gate shared by all public customer-auth API routes. */
export function isCustomerAuthFeatureEnabled(): boolean {
  return isCustomerAuthFeatureReady(process.env);
}
