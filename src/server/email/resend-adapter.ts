import "server-only";

import { Resend } from "resend";

import { getServerEnv } from "@/config/env";
import { AppError } from "@/server/http/app-error";
import { logger } from "@/server/logging/logger";

import type { EmailMessage, EmailSendResult, EmailService } from "./email-service";

/**
 * Resend delivery (SYSTEM_DESIGN §45). Provider failures become
 * EXTERNAL_SERVICE_ERROR without passing the provider's response on
 * (API_DESIGN §103). Logs carry the category only: never the recipient,
 * the body or links (which hold tokens).
 */
export class ResendEmailService implements EmailService {
  async send(message: EmailMessage): Promise<EmailSendResult> {
    const env = getServerEnv();
    if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
      logger.error("email.not_configured", { category: message.category });
      throw emailFailed();
    }

    try {
      const { data, error } = await new Resend(env.RESEND_API_KEY).emails.send(
        {
          from: env.RESEND_FROM_EMAIL,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
          ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        },
        message.idempotencyKey ? { idempotencyKey: message.idempotencyKey } : undefined,
      );
      if (error || !data) {
        logger.error("email.send_failed", {
          category: message.category,
          reason: error?.name,
          status: error && "statusCode" in error ? error.statusCode : undefined,
          // Resend explains configuration problems here (e.g. an unverified
          // sender domain). Addresses are masked; bodies and links never logged.
          detail: maskEmails(error?.message),
        });
        throw emailFailed();
      }
      return { providerMessageId: data.id };
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.error("email.send_failed", { category: message.category, reason: "exception" });
      throw emailFailed();
    }
  }
}

/** "no-reply@example.com" → "[email]@example.com": keeps the domain, which is what matters. */
export function maskEmails(text: string | undefined): string | undefined {
  return text?.replace(/[^\s<>"'@]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, "[email]@$1").slice(0, 300);
}

function emailFailed() {
  return new AppError("EXTERNAL_SERVICE_ERROR", "We couldn't send the email. Please try again.");
}
