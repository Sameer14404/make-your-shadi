/**
 * Internal email abstraction (SYSTEM_DESIGN §45). Business modules depend on
 * this interface, never on the Resend SDK directly.
 */

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Where replies go, e.g. the member who sent a guest invitation. */
  replyTo?: string;
  /** Provider-level idempotency key, used for bulk jobs (SYSTEM_DESIGN §52). */
  idempotencyKey?: string;
  /** Low-cardinality label for logs, e.g. "password-reset". Never include tokens. */
  category: string;
};

export type EmailSendResult = { providerMessageId: string };

export interface EmailService {
  send(message: EmailMessage): Promise<EmailSendResult>;
}
