"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useInAppBrowser } from "@/components/account/InstagramNotice";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAccount } from "@/lib/account";
import { practiceCalendar, validTime, type Schedule } from "@/lib/reminders";
import { IPhoneReminderGuide } from "./IPhoneReminderGuide";

const subscribe = () => () => {};

function browserSupport() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone ||
    window.matchMedia("(display-mode: standalone)").matches;
  if (ios && !standalone) return "install";
  return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
    ? "push" : "calendar";
}

async function subscribeDevice(publicKey: string) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const registration = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    const oldKey = new Uint8Array(existing.options.applicationServerKey ?? new ArrayBuffer(0));
    if (key.every((byte, index) => oldKey[index] === byte)) return existing;
    await existing.unsubscribe();
  }
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

async function deviceFingerprint() {
  if (!("serviceWorker" in navigator) || Notification.permission !== "granted") return "";
  const registration = await navigator.serviceWorker.getRegistration("/");
  const sub = await registration?.pushManager.getSubscription();
  if (!sub) return "";
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sub.endpoint));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

function downloadCalendar(time: string) {
  const file = new Blob([practiceCalendar(time, window.location.origin)], { type: "text/calendar;charset=utf-8" });
  const link = document.createElement("a");
  link.download = "bia-practice.ics";
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export function PracticeReminder({ publicKey, preview }: { publicKey: string | null; preview: boolean }) {
  const { status } = useAccount();
  const embedded = useInAppBrowser();
  const support = useSyncExternalStore(subscribe, browserSupport, () => "calendar");
  const [time, setTime] = useState("19:00");
  const [saved, setSaved] = useState<(Schedule & { thisDevice?: boolean }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const eligible = !!publicKey && (preview || status === "signedIn");
  const canPush = eligible && support === "push" && !embedded;
  const needsInstall = !!publicKey && support === "install";

  useEffect(() => {
    if (!eligible) return;
    const controller = new AbortController();
    async function load() {
      try {
        const device = await deviceFingerprint().catch(() => "");
        const response = await fetch("/api/reminders", { headers: { "X-Bia-Device": device }, cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const schedule: Schedule | null = await response.json();
        if (controller.signal.aborted) return;
        setSaved(schedule);
        if (schedule) setTime(schedule.time);
      } catch {
        if (!controller.signal.aborted) setMessage("Couldn’t check reminders. Refresh to try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [eligible]);

  async function changePush(action: "save" | "remove" | "test") {
    if (!publicKey || busy) return;
    const enabled = action !== "remove";
    setBusy(true);
    setMessage("");
    try {
      const subscription = enabled ? await subscribeDevice(publicKey) : null;
      if (enabled && !subscription) {
        setMessage("Notifications are off. Allow them in your device settings or use your calendar.");
        return;
      }
      const response = await fetch("/api/reminders", {
        method: action === "test" ? "POST" : enabled ? "PUT" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: enabled ? JSON.stringify({ subscription, time: time || "19:00", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) : undefined,
      });
      if (response.status === 429) {
        setMessage("Please wait 30 seconds between tests.");
        return;
      }
      if (!response.ok) throw new Error();
      if (action === "test") {
        setMessage("Test scheduled in 10 seconds. This only checks this device. Tap Save on this device to update daily reminders.");
        return;
      }
      setSaved(await response.json());
      if (!enabled && "serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
        const local = await registration?.pushManager?.getSubscription().catch(() => null);
        await local?.unsubscribe().catch(() => false);
      }
      setMessage(enabled ? "Daily notifications saved on this device." : "Daily notifications turned off.");
    } catch {
      setMessage(action === "test" ? "Couldn’t schedule the test. Check notification permissions and try again."
        : enabled ? "Couldn’t save this reminder. Try again or use your calendar." : "Couldn’t turn off reminders. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="reminders" className="flex scroll-mt-4 flex-col gap-3">
      <div>
        <h2 className="font-extrabold">Daily practice reminder</h2>
        <p className="text-sm text-ink-muted">
          {embedded ? "Use the app menu to open Bia in Chrome or Safari to set up reminders."
            : needsInstall ? "For daily notifications, add Bia to your Home Screen first."
            : canPush ? "Choose a time and allow notifications. You’ll get a daily reminder even when Bia is closed. Tap it to practice."
            : "Choose a time for five minutes of Farsi each day."}
        </p>
      </div>
      {needsInstall && <IPhoneReminderGuide expanded preview={preview} saved={!!saved} />}
      {eligible && saved && (
        <p className="text-sm font-bold text-success-ink">Reminder saved for {saved.time} ({saved.timeZone.replaceAll("_", " ")}).</p>
      )}
      {eligible && saved?.thisDevice === false && (
        <p role="alert" className="text-sm font-bold">This device doesn’t match your saved reminder. Open Bia on the device you want to use and tap Save on this device.</p>
      )}
      {!embedded && (
        <>
          {needsInstall && <h3 className="mt-1 font-extrabold">Or use your calendar</h3>}
          <label className="flex items-center justify-between gap-3 rounded-tile bg-surface-2 px-3 py-2 font-bold">
            Local time
            <input type="time" required value={time} disabled={busy || (eligible && loading)}
              onChange={(event) => { setTime(event.target.value); setMessage(""); }}
              className="min-h-12 min-w-0 rounded-xl border-2 border-border bg-surface px-2 text-base font-extrabold text-primary" />
          </label>
        </>
      )}
      {canPush ? (
        <>
          <Button disabled={busy || loading || !validTime(time)} onClick={() => changePush("save")}>
            {loading ? "Checking…" : saved ? "Save on this device" : "Turn on notifications"}
          </Button>
          <Button variant="secondary" disabled={busy || loading} onClick={() => changePush("test")}>
            Send test in 10 seconds
          </Button>
          <p className="text-sm text-ink-muted">
            {preview ? "Private preview · Daily reminders run for the next two days on this device. No sign-in needed."
              : "One device per account. Saving here replaces your previous device. Signing out keeps reminders on."}
          </p>
        </>
      ) : !embedded && publicKey && support === "push" && status === "signedOut" ? (
        <p className="text-sm text-ink-muted">Sign in above for push notifications, or use your calendar for free.</p>
      ) : null}
      <p role="status" className="text-sm font-bold empty:hidden">{message}</p>
      {eligible && saved && (
        <Button variant="secondary" disabled={busy} onClick={() => changePush("remove")}>Turn off notifications</Button>
      )}
      {!embedded && (
        <>
          <Button variant="secondary" disabled={!validTime(time) || busy || (eligible && loading)}
            onClick={() => { downloadCalendar(time); setMessage("Open the calendar file, save the series and check that alerts are on."); }}>
            Add to calendar
          </Button>
          <p className="text-sm text-ink-muted">Open the .ics file to add a daily alert. Edit or remove the series in your calendar.{saved && eligible ? " Use one option to avoid double reminders." : ""}</p>
        </>
      )}
      {publicKey && !needsInstall && <IPhoneReminderGuide expanded={false} preview={preview} saved={!!saved} />}
    </Card>
  );
}
