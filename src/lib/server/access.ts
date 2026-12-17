import { createHash } from "node:crypto";
import type { Redis } from "@upstash/redis";
import { currentAccount, type GoogleAccount } from "@/auth";
import { COURSE_ID } from "@/lib/course";
import { isSyncEnabled } from "./env";
import { getKV } from "./progressStore";

export type CourseAccess = "guest" | "free" | "pending" | "failed" | "paid" | "error" | "owner" | "gift" | "verify";

export function hasFullAccess(access: CourseAccess) {
  return access === "paid" || access === "owner" || access === "gift";
}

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

// Keep access grants separate from purchases, refunds, and the preview database namespace.
export function grantKey() {
  return `bia:grants:${stripeMode() ?? "disabled"}:${COURSE_ID}`;
}

export function googleEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return null;
  const [local, domain] = email.split("@");
  if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || email.includes("..")) return null;
  return domain.split(".").every(part => part.length <= 63 && !part.startsWith("-") && !part.endsWith("-")) ? email : null;
}

export function isOwnerEmail(email: string | null) {
  const owner = googleEmail(process.env.BIA_OWNER_EMAIL);
  return !!owner && googleEmail(email) === owner;
}

function ownership(account: GoogleAccount) {
  if (!isOwnerEmail(account.email)) return null;
  return account.verified ? "owner" : "verify";
}

export async function ownerStatus() {
  if (!isSyncEnabled() || !stripeMode() || !process.env.BIA_OWNER_EMAIL) return null;
  const account = await currentAccount();
  return account && ownership(account);
}

// Bind each address to its first verified Google account. A concurrent removal
// must win, and a recycled address must not inherit someone else's access.
const CLAIM = `
  local grant = redis.call("HGET", KEYS[1], ARGV[1])
  if grant == "unclaimed" then
    redis.call("HSET", KEYS[1], ARGV[1], ARGV[2])
    return 1
  end
  return grant == ARGV[2] and 1 or 0
`;

export async function freeAccess(db: Redis, account: GoogleAccount): Promise<"owner" | "gift" | "verify" | null> {
  if (!stripeMode()) return null;
  const owner = ownership(account);
  if (owner) return owner;
  const email = googleEmail(account.email);
  if (!email) return null;
  const grant = await db.hget<string>(grantKey(), email);
  if (!grant) return null;
  // Sessions issued before email verification was recorded need a fresh Google sign-in.
  if (!account.verified) return "verify";
  const buyer = buyerId(account.sub);
  if (grant === buyer) return "gift";
  if (grant !== "unclaimed") return null;
  return await db.eval(CLAIM, [grantKey()], [email, buyer]) === 1 ? "gift" : null;
}

export async function courseAccess(): Promise<CourseAccess> {
  const account = isSyncEnabled() ? await currentAccount() : null;
  if (!account) return "guest";
  if (!stripeMode()) return "free";
  if (ownership(account) === "owner") return "owner";
  const db = getKV();
  if (!db) return "error";
  try {
    const [state, access] = await Promise.all([
      db.hget<string>(purchaseKey(buyerId(account.sub)), "state"),
      freeAccess(db, account),
    ]);
    if (state === "paid") return "paid";
    return access ?? (state === "pending" || state === "failed" ? state : "free");
  } catch {
    // A storage failure must neither unlock lessons nor invite a duplicate payment.
    return "error";
  }
}
