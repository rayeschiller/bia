import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "@/components/account/GoogleButton";
import { InstagramNotice } from "@/components/account/InstagramNotice";
import { Card } from "@/components/ui/Card";
import { CheckIcon } from "@/components/ui/icons";
import { COURSE_PRICE, FREE_UNITS } from "@/lib/course";
import { courseAccess, hasFullAccess, stripeMode } from "@/lib/server/access";
import { billingConfig } from "@/lib/server/billing";
import { path } from "@/lib/server/course";
import { isSyncEnabled } from "@/lib/server/env";
import { CheckoutButton, ConfirmingPayment } from "./CheckoutButton";

export const metadata: Metadata = { title: "The full Farsi course · Bia", robots: { index: false } };

export default async function UnlockPage({ searchParams }: PageProps<"/unlock">) {
  const { checkout } = await searchParams;
  const access = await courseAccess();
  const ready = Boolean(billingConfig());
  const testMode = stripeMode() === "test";
  const support = process.env.BIA_SUPPORT_EMAIL?.trim();
  const remaining = path.slice(FREE_UNITS);
  const unlocked = hasFullAccess(access);
  const waiting = access === "pending" || (access === "free" && checkout === "return");
  return (
    <main className="mx-auto w-full max-w-lg px-4 pt-3 pb-10">
      <Link className="inline-flex min-h-12 items-center gap-2 font-extrabold text-primary" href="/">← Back to Learn</Link>
      <section className="learn-unit-banner rounded-card bg-primary px-5 py-5 text-on-primary dark:bg-[#1646a0] dark:text-white">
        <p className="text-xs font-extrabold tracking-wider uppercase">Bia · Units 6–13</p>
        <h1 className="mt-1 text-2xl leading-tight font-black">{unlocked ? "Your full course is ready!" : "Take your Farsi out for tea"}</h1>
        <p className="mt-2 font-bold">Make plans, ask for directions and order at a café.</p>
      </section>
      <InstagramNotice />
      <Card className="my-4 flex flex-col gap-3">
        {ready && testMode && access !== "gift" && access !== "owner" && access !== "verify" && (
          <div className="rounded-tile bg-primary-soft px-3 py-3 text-sm">
            <p className="font-extrabold text-primary">Stripe test mode · No real charges</p>
            {access === "paid" ? <p>This test unlock is temporary.</p> : (
              <p className="mt-1">Use the test card <strong className="whitespace-nowrap select-all">4242 4242 4242 4242</strong> with any future expiry and three-digit CVC. Never enter real card details.</p>
            )}
          </div>
        )}
        {unlocked ? (
          <>
            <p className="flex items-center gap-2 font-extrabold text-success-ink">
              <CheckIcon /> {access === "owner" ? "Full access as the course owner"
                : access === "gift" ? "Free access to the full course"
                : testMode ? "Test purchase confirmed" : "Purchased with this account"}
            </p>
            <p>Continue from your last lesson. Each unit opens as you finish the one before it.</p>
            <Link href="/" className="flex min-h-12 items-center justify-center rounded-2xl bg-primary font-extrabold text-on-primary">Continue learning</Link>
          </>
        ) : access === "verify" ? (
          <>
            <p>Sign in with Google again to confirm your email and use your free access.</p>
            <GoogleButton redirectTo="/unlock" />
          </>
        ) : access === "error" ? (
          <p role="alert">We couldn’t check your purchase. Refresh this page in a moment. Please don’t pay again.</p>
        ) : waiting ? <ConfirmingPayment /> : (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="min-w-0 text-lg leading-tight font-black">
                {remaining.flatMap((unit) => unit.lessons).length} more lessons,{" "}
                <span className="mt-1 block text-sm font-extrabold text-primary">plus new lessons every month</span>
              </h2>
              <span className="shrink-0 text-2xl font-black text-primary">{COURSE_PRICE}</span>
            </div>
            <p className="-mt-2 text-sm font-bold text-ink-muted">One payment in USD plus applicable tax. No subscription. Work through each unit in order.</p>
            {checkout === "cancel" && <p role="status">Checkout canceled. Your free practice is still here.</p>}
            {access === "failed" && <p role="status">Your last payment didn’t complete. You can try again or continue with free practice.</p>}
            {access === "guest" && isSyncEnabled() ? (
              <>
                <GoogleButton redirectTo="/unlock" />
                <p className="text-sm text-ink-muted">Sign in before paying, or use the same Google account to restore a purchase.</p>
              </>
            ) : ready ? <CheckoutButton testMode={testMode} /> : null}
            {!ready && <p role="status" className="font-bold text-ink-muted">Purchases are currently unavailable.</p>}
            <p className="border-t border-border pt-3 text-sm text-ink-muted">Units 1–5, review of free lessons and practice reminders stay free.</p>
          </>
        )}
        {support && /^[^\s@?]+@[^\s@?]+\.[^\s@?]+$/.test(support) && (
          <p className="text-sm">Paid but still locked? Check your Google account, then{" "}
            <a className="font-bold underline" href={`mailto:${support}?subject=Bia%20purchase`}>contact support</a>
            {" "}with your receipt number. Please don’t send card details.</p>
        )}
      </Card>
      <h2 className="mb-2 text-lg font-black">Inside the course</h2>
      <ol className="divide-y divide-border" start={FREE_UNITS + 1}>
        {remaining.map((unit, index) => (
          <li key={unit.id} className="flex items-center gap-3 py-2">
            <span aria-hidden className="text-xl">{unit.emoji}</span>
            <span className="font-bold">{FREE_UNITS + index + 1}. {unit.title}</span>
          </li>
        ))}
      </ol>
    </main>
  );
}
