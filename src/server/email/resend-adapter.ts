import "server-only";

import { AppError } from "@/server/http/app-error";

import type { EmailMessage, EmailSendResult, EmailService } from "./email-service";

/**
 * Resend adapter: a stub until step 2 (password reset) needs real delivery.
 * Not called anywhere yet. Provider errors must be mapped to
 * EXTERNAL_SERVICE_ERROR without leaking provider responses (API_DESIGN §103).
 */
export class ResendEmailService implements EmailService {
  async send(message: EmailMessage): Promise<EmailSendResult> {
    void message;
    throw new AppError("INTERNAL_ERROR", "Email delivery is not implemented yet");
  }
}
