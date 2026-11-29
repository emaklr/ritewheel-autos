import "server-only";

import {
  buildCustomerAuthUrl,
  getTransactionalEmailConfig,
} from "@/lib/email/email-config";
import {
  sendEmailWithProvider,
  type EmailSendResult,
} from "@/lib/email/email-provider";
import { createResendEmailProvider } from "@/lib/email/resend-provider";
import {
  renderCustomerPasswordResetEmail,
  renderCustomerSecurityNotificationEmail,
  renderCustomerVerificationEmail,
  type CustomerSecurityEmailEvent,
} from "@/lib/email/customer-auth-templates";

async function deliverCustomerEmail(input: {
  to: string;
  eventKey: string;
  content: { subject: string; html: string; text: string };
}): Promise<EmailSendResult> {
  const config = getTransactionalEmailConfig();
  const provider = createResendEmailProvider(config.apiKey);

  return sendEmailWithProvider(provider, config.from, {
    to: input.to,
    idempotencyKey: input.eventKey,
    ...input.content,
  });
}

/** Called for both initial verification and resend, using a new token record ID for each new link. */
export async function sendCustomerVerificationEmail(input: {
  to: string;
  displayName?: string | null;
  token: string;
  tokenRecordId: string;
}): Promise<EmailSendResult> {
  const config = getTransactionalEmailConfig();
  const verificationUrl = buildCustomerAuthUrl(
    "verification",
    input.token,
    config.appUrl,
  );

  return sendEmailWithProvider(
    createResendEmailProvider(config.apiKey),
    config.from,
    {
      to: input.to,
      idempotencyKey: `customer-auth/verification/${input.tokenRecordId}`,
      ...renderCustomerVerificationEmail({
        displayName: input.displayName,
        verificationUrl,
      }),
    },
  );
}

export async function sendCustomerPasswordResetEmail(input: {
  to: string;
  displayName?: string | null;
  token: string;
  tokenRecordId: string;
}): Promise<EmailSendResult> {
  const config = getTransactionalEmailConfig();
  const resetUrl = buildCustomerAuthUrl(
    "password-reset",
    input.token,
    config.appUrl,
  );

  return sendEmailWithProvider(
    createResendEmailProvider(config.apiKey),
    config.from,
    {
      to: input.to,
      idempotencyKey: `customer-auth/password-reset/${input.tokenRecordId}`,
      ...renderCustomerPasswordResetEmail({
        displayName: input.displayName,
        resetUrl,
      }),
    },
  );
}

export async function sendCustomerSecurityNotificationEmail(input: {
  to: string;
  displayName?: string | null;
  event: CustomerSecurityEmailEvent;
  eventId: string;
  occurredAt: Date;
}): Promise<EmailSendResult> {
  const config = getTransactionalEmailConfig();

  return sendEmailWithProvider(
    createResendEmailProvider(config.apiKey),
    config.from,
    {
      to: input.to,
      idempotencyKey: `customer-auth/security/${input.eventId}`,
      ...renderCustomerSecurityNotificationEmail({
        displayName: input.displayName,
        event: input.event,
        occurredAt: input.occurredAt,
      }),
    },
  );
}
