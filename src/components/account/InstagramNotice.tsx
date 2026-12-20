"use client";

import { useSyncExternalStore } from "react";
import { Card } from "@/components/ui/Card";

const subscribe = () => () => {};

export function useInAppBrowser() {
  return useSyncExternalStore(subscribe, () => /Instagram|TikTok|musical_ly|BytedanceWebview|FBAN|FBAV/i.test(navigator.userAgent), () => false);
}

export function InstagramNotice() {
  const embedded = useInAppBrowser();
  if (!embedded) return null;
  return (
    <Card className="mt-4 text-sm">
      <p className="font-extrabold">Open in Safari or Chrome before starting</p>
      <p className="mt-1 text-ink-muted">Use the app menu to open Bia in your browser for Google sign-in, purchases and reminders. Progress saved here won’t transfer between browsers.</p>
    </Card>
  );
}
