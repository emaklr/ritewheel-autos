import type { RenderedEmail } from "@/lib/email/email-provider";

export type CustomerSecurityEmailEvent =
  | "PASSWORD_CHANGED"
  | "EMAIL_ADDRESS_CHANGED";

export interface CustomerAuthEmailIdentity {
  displayName?: string | null;
}

function greeting(displayName?: string | null): string {
  const name = displayName
    ?.replace(/[\\u0000-\\u001F\\u007F]/g, " ")
    .replace(/\\s+/g, " ")
    .trim()
    .slice(0, 80);
  return name ? `Hello ${name},` : "Hello,";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function validateActionUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError("Customer authentication email links must be absolute URLs.");
  }

  const localHttp =
    url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1");

  if (
    (url.protocol !== "https:" && !localHttp) ||
    url.username ||
    url.password
  ) {
    throw new TypeError("Customer authentication email links must use HTTPS.");
  }

  return url.toString();
}

function renderActionEmail(input: {
  subject: string;
  heading: string;
  displayName?: string | null;
  explanation: string;
  actionLabel: string;
  actionUrl: string;
  expiry: string;
  ignoreNote: string;
}): RenderedEmail {
  const name = greeting(input.displayName);
  const subject = input.subject;
  const actionUrl = validateActionUrl(input.actionUrl);
  const safeUrl = escapeHtml(actionUrl);

  return {
    subject,
    text: [
      name,
      "",
      input.explanation,
      "",
      `${input.actionLabel}: ${actionUrl}`,
      "",
      input.expiry,
      input.ignoreNote,
      "",
      "Ritewheel Autos",
    ].join("\n"),
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f5f7fb;color:#172033;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e5eaf2;border-radius:12px;">
          <tr><td style="padding:32px;">
            <p style="margin:0 0 24px;color:#334e78;font-size:14px;font-weight:bold;letter-spacing:.04em;">RITEWHEEL AUTOS</p>
            <h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;">${escapeHtml(input.heading)}</h1>
            <p style="margin:0 0 16px;">${escapeHtml(name)}</p>
            <p style="margin:0 0 24px;line-height:1.6;">${escapeHtml(input.explanation)}</p>
            <p style="margin:0 0 24px;">
              <a href="${safeUrl}" style="display:inline-block;padding:13px 20px;border-radius:8px;background:#174ea6;color:#ffffff;text-decoration:none;font-weight:bold;">${escapeHtml(input.actionLabel)}</a>
            </p>
            <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#536176;">If the button does not work, copy this link into your browser:<br><a href="${safeUrl}" style="color:#174ea6;overflow-wrap:anywhere;">${safeUrl}</a></p>
            <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#536176;">${escapeHtml(input.expiry)}</p>
            <p style="margin:0;font-size:13px;line-height:1.6;color:#536176;">${escapeHtml(input.ignoreNote)}</p>
          </td></tr>
        </table>
        <p style="margin:18px 0 0;font-size:12px;color:#69778b;">Ritewheel Autos</p>
      </td></tr>
    </table>
  </body>
</html>`,
  };
}

export function renderCustomerVerificationEmail(input: CustomerAuthEmailIdentity & {
  verificationUrl: string;
}): RenderedEmail {
  return renderActionEmail({
    subject: "Verify your Ritewheel Autos email",
    heading: "Confirm your email address",
    displayName: input.displayName,
    explanation: "Confirm this email address to finish setting up your Ritewheel Autos customer account.",
    actionLabel: "Verify email address",
    actionUrl: input.verificationUrl,
    expiry: "This verification link expires in 24 hours.",
    ignoreNote: "If you did not request a Ritewheel Autos account, you can ignore this email.",
  });
}

export function renderCustomerPasswordResetEmail(input: CustomerAuthEmailIdentity & {
  resetUrl: string;
}): RenderedEmail {
  return renderActionEmail({
    subject: "Reset your Ritewheel Autos password",
    heading: "Reset your password",
    displayName: input.displayName,
    explanation: "We received a request to reset the password for your Ritewheel Autos customer account.",
    actionLabel: "Reset password",
    actionUrl: input.resetUrl,
    expiry: "This password reset link expires in 30 minutes.",
    ignoreNote: "If you did not request a password reset, you can ignore this email. Your password will not change unless the link is used.",
  });
}

export function renderCustomerSecurityNotificationEmail(input: CustomerAuthEmailIdentity & {
  event: CustomerSecurityEmailEvent;
  occurredAt: Date;
}): RenderedEmail {
  const eventText =
    input.event === "PASSWORD_CHANGED"
      ? "The password for your Ritewheel Autos customer account was changed."
      : "The email address for your Ritewheel Autos customer account was changed.";

  const subject =
    input.event === "PASSWORD_CHANGED"
      ? "Your Ritewheel Autos password was changed"
      : "Your Ritewheel Autos email address was changed";

  const name = greeting(input.displayName);
  const occurredAt = input.occurredAt.toISOString();

  return {
    subject,
    text: [
      name,
      "",
      eventText,
      `Time recorded (UTC): ${occurredAt}`,
      "",
      "If you did not make this change, use the password recovery option on the official Ritewheel Autos website and contact the dealership through its published contact details.",
      "",
      "Ritewheel Autos",
    ].join("\n"),
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f5f7fb;color:#172033;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e5eaf2;border-radius:12px;">
          <tr><td style="padding:32px;">
            <p style="margin:0 0 24px;color:#334e78;font-size:14px;font-weight:bold;letter-spacing:.04em;">RITEWHEEL AUTOS</p>
            <h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;">Account security update</h1>
            <p style="margin:0 0 16px;">${escapeHtml(name)}</p>
            <p style="margin:0 0 12px;line-height:1.6;">${escapeHtml(eventText)}</p>
            <p style="margin:0 0 20px;font-size:13px;color:#536176;">Time recorded (UTC): ${escapeHtml(occurredAt)}</p>
            <p style="margin:0;line-height:1.6;">If you did not make this change, use the password recovery option on the official Ritewheel Autos website and contact the dealership through its published contact details.</p>
          </td></tr>
        </table>
        <p style="margin:18px 0 0;font-size:12px;color:#69778b;">Ritewheel Autos</p>
      </td></tr>
    </table>
  </body>
</html>`,
  };
}
