"use client";

import { useSyncExternalStore } from "react";

import { safeNextHref } from "./auth-routes";

const noop = () => () => {};

/**
 * The allowed `?next=` value on /login and /signup, read in the browser so the
 * pages stay static. `null` while server-rendering and hydrating.
 */
export function useNextParam(): string | null {
  return useSyncExternalStore(
    noop,
    () => safeNextHref(new URLSearchParams(window.location.search).get("next")),
    () => null,
  );
}
