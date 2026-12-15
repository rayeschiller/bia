"use client";

import { useSyncExternalStore } from "react";

const KEY = "bia:show-persian-script";
const EVENT = "bia:script-preference";
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(EVENT, notify);
  };
}
function snapshot() {
  try { return localStorage.getItem(KEY) === "true"; } catch { return false; }
}
/** Separate device preference: existing progress and sync contracts stay compatible. */
export function usePersianScript() {
  const showScript = useSyncExternalStore(subscribe, snapshot, () => false);
  return [showScript, (value: boolean) => {
    try { localStorage.setItem(KEY, String(value)); } catch { /* Storage may be disabled. */ }
    window.dispatchEvent(new Event(EVENT));
  }] as const;
}
