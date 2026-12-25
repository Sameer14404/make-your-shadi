import "server-only";

import type { EmailService } from "./email-service";
import { ResendEmailService } from "./resend-adapter";

export type { EmailMessage, EmailService } from "./email-service";

let service: EmailService | undefined;

/** The app's email service. Tests replace this module with a fake. */
export function getEmailService(): EmailService {
  service ??= new ResendEmailService();
  return service;
}
