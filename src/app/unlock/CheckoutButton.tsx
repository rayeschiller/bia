"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useInstagram } from "@/components/account/InstagramNotice";
import { Button } from "@/components/ui/Button";
import { COURSE_PRICE } from "@/lib/course";

export function CheckoutButton({ testMode }: { testMode: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const instagram = useInstagram();
  if (instagram) return null;

  const start = async () => {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/api/checkout", { method: "POST" });
      if (response.status === 401) return window.location.replace("/unlock");
      if (!response.ok) throw new Error();
      const { url } = await response.json();
      window.location.assign(url);
    } catch {
      setBusy(false);
      setError(true);
    }
  };
  return (
    <>
      <Button onClick={start} disabled={busy}>{busy ? "Opening Stripe…" : testMode ? "Try Stripe test checkout" : `Continue to Stripe · ${COURSE_PRICE} + tax`}</Button>
      {error && <p role="alert" className="text-sm text-error-ink">Couldn’t open Stripe. Refresh and try again.</p>}
    </>
  );
}

/** A redirect is never proof of payment. Refresh the server's webhook-backed status. */
export function ConfirmingPayment() {
  const router = useRouter();
  useEffect(() => {
    const timers = [1500, 3500, 7000, 15000].map((delay) => setTimeout(() => router.refresh(), delay));
    return () => timers.forEach(clearTimeout);
  }, [router]);
  return (
    <div role="status">
      <h2 className="text-xl font-black">Checking your payment</h2>
      <p className="my-2 text-ink-muted">Some payments take longer. You can keep practicing and check back here. Please don’t pay again.</p>
      <Button variant="secondary" onClick={() => window.location.replace("/unlock")}>Check purchase</Button>
    </div>
  );
}
