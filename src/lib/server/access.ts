import { createHash } from "node:crypto";
import { currentUserId } from "@/auth";
import { COURSE_ID } from "@/lib/course";
import { isSyncEnabled } from "./env";
import { getKV } from "./progressStore";

export type CourseAccess = "guest" | "free" | "pending" | "failed" | "paid" | "error";

// Stripe only needs a stable, opaque reference. Never take it from a form or progress.
export function buyerId(sub: string) {
  return createHash("sha256").update(`bia:google:${sub}`).digest("hex");
}

/** Hosting and Stripe are independent. Real payments require an explicit live release. */
export function stripeMode(): "test" | "live" | null {
  const production = process.env.VERCEL_ENV === "production";
  const mode = process.env.BIA_STRIPE_MODE;
  if (mode === "test" || (!production && !mode)) return "test";
  if (mode === "live" && production) return "live";
  return null;
}

export function purchaseKey(buyer: string) {
  return `bia:orders:${stripeMode() ?? "disabled"}:${COURSE_ID}:${buyer}`;
}

export async function courseAccess(): Promise<CourseAccess> {
  const sub = isSyncEnabled() ? await currentUserId() : null;
  if (!sub) return "guest";
  if (!stripeMode()) return "free";
  const db = getKV();
  if (!db) return "error";
  try {
    const state = await db.hget<string>(purchaseKey(buyerId(sub)), "state");
    return state === "paid" || state === "pending" || state === "failed" ? state : "free";
  } catch {
    // A storage failure must neither unlock lessons nor invite a duplicate payment.
    return "error";
  }
}
