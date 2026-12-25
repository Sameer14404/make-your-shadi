"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { AuthBanner } from "./auth-banner";
import { LOGIN_NOTICES, parseLoginNotice } from "./auth-routes";

/** "You've signed out." / "You were signed out for your security." from `?reason=`. */
export function LoginNotice() {
  const searchParams = useSearchParams();
  const [dismissed, setDismissed] = useState(false);
  const key = parseLoginNotice(`?${searchParams.toString()}`);
  if (!key || dismissed) return null;

  const notice = LOGIN_NOTICES[key];
  return (
    <AuthBanner tone={notice.tone} onDismiss={() => setDismissed(true)}>
      {notice.text}
    </AuthBanner>
  );
}
