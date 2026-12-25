"use client";

import { useState } from "react";

import { Icon } from "@/components/icons";

import { AuthField, type AuthFieldProps } from "./auth-field";

/** Password input with the design's show/hide toggle. */
export function PasswordField(props: Omit<AuthFieldProps, "type" | "trailing">) {
  const [visible, setVisible] = useState(false);
  return (
    <AuthField
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="flex size-12 items-center justify-center rounded-lg text-fg-secondary hover:text-fg"
        >
          <Icon name={visible ? "eye" : "eyeOff"} size={20} />
        </button>
      }
    />
  );
}
