"use client";

import { useSyncExternalStore } from "react";
import { Card } from "@/components/ui/Card";

const subscribe = () => () => {};

export function useInstagram() {
  return useSyncExternalStore(subscribe, () => /Instagram/i.test(navigator.userAgent), () => false);
}

export function InstagramNotice() {
  const instagram = useInstagram();
  if (!instagram) return null;
  return (
    <Card className="mt-4 text-sm">
      <p className="font-extrabold">Visiting from Instagram?</p>
      <p className="mt-1 text-ink-muted">Tap ••• and open Bia in Safari or Chrome to sign in, buy lessons or set reminders. Progress you make inside Instagram won’t transfer to another browser.</p>
    </Card>
  );
}
