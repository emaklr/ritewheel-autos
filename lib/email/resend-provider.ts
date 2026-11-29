import "server-only";

import { Resend } from "resend";
import {
  EmailDeliveryError,
  type EmailProvider,
  type OutboundEmail,
} from "@/lib/email/email-provider";

/** A thin server-only adapter; retries must reuse the same event idempotency key. */
export function createResendEmailProvider(apiKey: string): EmailProvider {
  if (!apiKey.trim()) {
    throw new TypeError("A Resend API key is required.");
  }

  const resend = new Resend(apiKey);

  return {
    async send(message: OutboundEmail) {
      const { data, error } = await resend.emails.send(
        {
          from: message.from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        },
        { idempotencyKey: message.idempotencyKey },
      );

      if (error) {
        throw new EmailDeliveryError("Resend rejected the transactional email request.", {
          cause: error,
        });
      }
      if (!data?.id) {
        throw new EmailDeliveryError("Resend did not return an email identifier.");
      }

      return { id: data.id };
    },
  };
}
