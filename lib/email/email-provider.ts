import { validateEmailSender } from "@/lib/email/email-config";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface OutboundEmail extends RenderedEmail {
  from: string;
  to: string;
  idempotencyKey: string;
}

export interface EmailSendResult {
  id: string;
}

export interface EmailProvider {
  send(message: OutboundEmail): Promise<EmailSendResult>;
}

export class EmailDeliveryError extends Error {
  constructor(message = "Transactional email delivery failed.") {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

const EMAIL_ADDRESS_PATTERN = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:/-]{1,256}$/;

function assertMessage(message: RenderedEmail & { to: string; idempotencyKey: string }): void {
  if (!EMAIL_ADDRESS_PATTERN.test(message.to)) {
    throw new TypeError("A valid recipient email address is required.");
  }
  if (
    !message.subject.trim() ||
    message.subject.length > 200 ||
    /[\r\n]/.test(message.subject)
  ) {
    throw new TypeError("Email subject is invalid.");
  }
  if (
    !message.html.trim() ||
    !message.text.trim() ||
    message.html.length > 100_000 ||
    message.text.length > 100_000
  ) {
    throw new TypeError("Email content is empty or exceeds the supported size.");
  }
  if (!IDEMPOTENCY_KEY_PATTERN.test(message.idempotencyKey)) {
    throw new TypeError("Email idempotency key must be 1–256 safe characters.");
  }
}

/** Provider injection keeps template and delivery behaviour testable offline. */
export async function sendEmailWithProvider(
  provider: EmailProvider,
  from: string,
  message: RenderedEmail & { to: string; idempotencyKey: string },
): Promise<EmailSendResult> {
  assertMessage(message);
  const safeFrom = validateEmailSender(from);

  try {
    return await provider.send({ ...message, from: safeFrom });
  } catch (error) {
    if (error instanceof EmailDeliveryError) throw error;
    throw new EmailDeliveryError("Transactional email delivery failed.");
  }
}
