import { getTransactionalEmailConfig, type EmailEnvironment } from "./email/email-config";

export interface CustomerAuthFeatureEnvironment extends EmailEnvironment {
  CUSTOMER_AUTH_ENABLED?: string;
  CUSTOMER_AUTH_RETENTION_POLICY_APPROVED?: string;
  CUSTOMER_AUTH_EMAIL_SENDER_VERIFIED?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
}

/** Every explicit rollout gate must pass before a public customer-auth route can mutate state. */
export function isCustomerAuthFeatureReady(env: CustomerAuthFeatureEnvironment): boolean {
  if (
    env.CUSTOMER_AUTH_ENABLED !== "true" ||
    env.CUSTOMER_AUTH_RETENTION_POLICY_APPROVED !== "true" ||
    env.CUSTOMER_AUTH_EMAIL_SENDER_VERIFIED !== "true" ||
    !env.UPSTASH_REDIS_REST_URL?.trim() ||
    !env.UPSTASH_REDIS_REST_TOKEN?.trim()
  ) return false;

  try {
    getTransactionalEmailConfig(env);
    return true;
  } catch {
    return false;
  }
}
