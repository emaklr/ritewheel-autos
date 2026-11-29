export type CustomerAuthEmailLinkKind = "verification" | "password-reset";

export interface EmailEnvironment {
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  APP_URL?: string;
  NODE_ENV?: string;
}

export interface TransactionalEmailConfig {
  apiKey: string;
  from: string;
  appUrl: string;
}

const EMAIL_ADDRESS_PATTERN = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function requiredValue(value: string | undefined, name: string): string {
  const normalized = value?.trim();
  if (!normalized) {
    throw new Error(`Transactional email is not configured: ${name} is required.`);
  }
  return normalized;
}

export function validateEmailSender(from: string): string {
  const normalized = from.trim();
  if (!normalized || /[\r\n]/.test(normalized)) {
    throw new TypeError("EMAIL_FROM must be a valid sender address.");
  }

  const match = /^(?:(.{1,80})\s+)?<([^<>]+)>$/.exec(normalized);
  const address = match ? match[2] : normalized;
  const displayName = match?.[1]?.trim();

  if (
    !EMAIL_ADDRESS_PATTERN.test(address) ||
    (match && (!displayName || /[<>]/.test(displayName)))
  ) {
    throw new TypeError("EMAIL_FROM must be an email address or a display name with an email address.");
  }

  return normalized;
}

/**
 * APP_URL is a trusted deployment setting, never derived from the request Host
 * header. Production requires HTTPS and all environments reject credentials,
 * paths, queries and fragments so links always start at the canonical origin.
 */
export function validateCanonicalAppUrl(
  value: string,
  nodeEnv: string | undefined,
): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError("APP_URL must be an absolute application URL.");
  }

  const isLocalHttp =
    url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1");

  if (
    (url.protocol !== "https:" && !isLocalHttp) ||
    (nodeEnv === "production" && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== "/" && url.pathname !== "")
  ) {
    throw new TypeError("APP_URL must be a canonical HTTPS origin (HTTP localhost is allowed outside production).");
  }

  return url.origin;
}

export function getTransactionalEmailConfig(
  env: EmailEnvironment = process.env,
): TransactionalEmailConfig {
  const apiKey = requiredValue(env.RESEND_API_KEY, "RESEND_API_KEY");
  if (/[\\r\\n\\s]/.test(apiKey)) {
    throw new TypeError("RESEND_API_KEY must not contain whitespace.");
  }
  const from = validateEmailSender(requiredValue(env.EMAIL_FROM, "EMAIL_FROM"));
  const rawAppUrl = requiredValue(env.APP_URL, "APP_URL");
  const appUrl = validateCanonicalAppUrl(rawAppUrl, env.NODE_ENV);

  return { apiKey, from, appUrl };
}

export function buildCustomerAuthUrl(
  kind: CustomerAuthEmailLinkKind,
  token: string,
  appUrl: string,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string {
  if (!TOKEN_PATTERN.test(token)) {
    throw new TypeError("Customer authentication token has an invalid format.");
  }

  const canonicalOrigin = validateCanonicalAppUrl(appUrl, nodeEnv);
  const path = {
    verification: "/account/verify-email",
    "password-reset": "/account/reset-password",
  }[kind];

  if (!path) {
    throw new TypeError("Unsupported customer authentication email link kind.");
  }
  const url = new URL(path, canonicalOrigin);
  url.searchParams.set("token", token);

  return url.toString();
}
