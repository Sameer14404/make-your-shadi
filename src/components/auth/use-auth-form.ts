"use client";

import { type FormEvent, useRef, useState } from "react";
import type { ZodType } from "zod";

import { type AuthFailure, submitAuth } from "./submit-auth";

/** A failure shown as a banner (field errors are shown next to the fields). */
export type BannerFailure = Exclude<AuthFailure, { kind: "fields" }>;

/**
 * Shared form logic: validate in the browser with the same Zod schema the API
 * uses, submit, and map the outcome to field errors or a banner.
 */
export function useAuthForm<TInput, TData>({
  schema,
  path,
  fields,
  onSuccess,
  onFailure,
}: {
  schema: ZodType<TInput>;
  path: string;
  /** Field names in display order, to focus the first invalid one. */
  fields: readonly string[];
  onSuccess: (data: TData) => void;
  onFailure?: (failure: AuthFailure) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<BannerFailure | null>(null);
  const [pending, setPending] = useState(false);

  function focusFirstInvalid(errors: Record<string, string>) {
    const first = fields.find((name) => errors[name]);
    if (first) formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const values = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
      setFieldErrors(errors);
      setBanner(null);
      focusFirstInvalid(errors);
      return;
    }

    setPending(true);
    setBanner(null);
    const outcome = await submitAuth<TData>(path, parsed.data);
    if (outcome.ok) {
      setFieldErrors({});
      // Stay pending while the next page loads.
      onSuccess(outcome.data);
      return;
    }

    setPending(false);
    onFailure?.(outcome);
    if (outcome.kind === "fields") {
      setFieldErrors(outcome.fieldErrors);
      focusFirstInvalid(outcome.fieldErrors);
    } else {
      setBanner(outcome);
    }
  }

  /** Clears a field's error as soon as the user edits it. */
  function clearFieldError(name: string) {
    setFieldErrors((errors) => {
      if (!errors[name]) return errors;
      const next = { ...errors };
      delete next[name];
      return next;
    });
  }

  return {
    formRef,
    fieldErrors,
    banner,
    pending,
    handleSubmit,
    clearFieldError,
    dismissBanner: () => setBanner(null),
  };
}
