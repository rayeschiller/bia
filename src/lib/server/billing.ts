import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import type { Redis } from "@upstash/redis";
import { COURSE_CENTS, COURSE_ID } from "@/lib/course";
import { buyerId, purchaseKey, stripeMode } from "./access";
import { isSyncEnabled } from "./env";

export function billingConfig() {
  const key = process.env.STRIPE_SECRET_KEY;
  const priceId = process.env.STRIPE_PRICE_ID;
  const signingSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const origin = process.env.BIA_SITE_URL;
  if (!isSyncEnabled() || !key || !signingSecret?.startsWith("whsec_") || !origin) return null;
  if (!priceId || !/^price_[a-zA-Z0-9]+$/.test(priceId)) return null;
  // The preview and production environments may share a database. Never mix modes.
  const mode = stripeMode();
  if (!mode || /^[rs]k_(test|live)_/.exec(key)?.[1] !== mode) return null;
  if (!URL.canParse(origin) || new URL(origin).origin !== origin) return null;
  if (!origin.startsWith("https://") && (process.env.VERCEL_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) return null;
  return { key, signingSecret, origin, priceId };
}

export function stripeClient(key: string) {
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 1 });
}

// Reserve a single Stripe idempotency key across tabs and retries. Stripe's
// default hosted sessions expire in 24 hours. Pending bank payments can take longer.
const RESERVE = `
  local state = redis.call("HGET", KEYS[1], "state")
  if state == "paid" or state == "pending" then return state end
  local existing = redis.call("HGET", KEYS[1], "attempt")
  if existing and tonumber(redis.call("HGET", KEYS[1], "expires") or 0) > tonumber(ARGV[2]) then return existing end
  redis.call("HDEL", KEYS[1], "state")
  redis.call("HSET", KEYS[1], "attempt", ARGV[1], "expires", tonumber(ARGV[2]) + 86520)
  if redis.call("HLEN", KEYS[1]) == 2 then redis.call("EXPIRE", KEYS[1], 86520) end
  return ARGV[1]
`;

export async function checkout(db: Redis, stripe: Stripe, sub: string, origin: string, priceId: string) {
  const buyer = buyerId(sub);
  const attempt = await db.eval<string[], string>(RESERVE, [purchaseKey(buyer)], [`v2_${randomUUID()}`, String(Math.floor(Date.now() / 1000))]);
  if (attempt === "paid" || attempt === "pending") return { url: "/unlock" };
  const metadata = { course: COURSE_ID, buyer, attempt };
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    integration_identifier: "bia_course_tjoqysvb",
    // Stripe requires identical parameters for retries of pre-branding sessions.
    ...(attempt.startsWith("v2_") ? { branding_settings: { display_name: "Bia" } } : {}),
    client_reference_id: buyer,
    metadata,
    payment_intent_data: { metadata },
    adaptive_pricing: { enabled: false },
    line_items: [{ quantity: 1, price: priceId }],
    automatic_tax: { enabled: true },
    expand: ["line_items.data.price.product"],
    success_url: `${origin}/unlock?checkout=return`,
    cancel_url: `${origin}/unlock?checkout=cancel`,
  }, { idempotencyKey: `bia-${attempt}` });
  // Refuse a wrong catalog price or product before sending a learner to pay.
  const price = session.line_items?.data[0]?.price;
  const product = price?.product;
  if (!session.url || stripeMode() !== (session.livemode ? "live" : "test") || session.mode !== "payment" ||
      session.currency !== "usd" || session.amount_subtotal !== COURSE_CENTS ||
      !session.automatic_tax?.enabled || price?.id !== priceId || price.type !== "one_time" ||
      price.tax_behavior !== "exclusive" || !product || typeof product === "string" ||
      product.deleted || product.metadata.course !== COURSE_ID || !product.tax_code) {
    throw new Error("Checkout unavailable");
  }
  return { url: session.url };
}

// Atomically handle retries and out-of-order events. A full refund is terminal
// for its payment. A later purchase can still grant access with a different ID.
const RECORD = `
  local action, attempt, payment = ARGV[1], ARGV[2], ARGV[3]
  local state = redis.call("HGET", KEYS[1], "state")
  local current = redis.call("HGET", KEYS[1], "attempt") == attempt
  local revoked = "refunded:" .. payment
  if action == "refunded" then
    redis.call("HSET", KEYS[1], revoked, "yes")
    if redis.call("HGET", KEYS[1], "payment") == payment or (current and state ~= "paid") then
      redis.call("HDEL", KEYS[1], "state", "payment", "attempt", "expires")
    end
  elseif action == "paid" then
    if redis.call("HEXISTS", KEYS[1], revoked) == 1 then return 0 end
    redis.call("HSET", KEYS[1], "state", "paid", "payment", payment, "attempt", attempt)
  elseif current and state ~= "paid" then
    if action == "pending" then
      redis.call("HSET", KEYS[1], "state", "pending")
    else
      redis.call("HDEL", KEYS[1], "attempt", "expires")
      redis.call("HSET", KEYS[1], "state", "failed")
      if redis.call("HLEN", KEYS[1]) == 1 then
        redis.call("EXPIRE", KEYS[1], 86400)
        return 1
      end
    end
  else return 0 end
  redis.call("PERSIST", KEYS[1])
  return 1
`;

export class InvalidCourseEvent extends Error {}

export async function recordStripeEvent(db: Redis, event: Stripe.Event) {
  if (stripeMode() !== (event.livemode ? "live" : "test")) return;
  // This Stripe account also serves other products. Only retry identifiable Bia events.
  const invalid = () => {
    const object = event.data.object as { metadata?: Stripe.Metadata | null };
    if (object.metadata?.course === COURSE_ID) throw new InvalidCourseEvent();
  };
  let action: "paid" | "pending" | "refunded" | "failed";
  let object: Stripe.Checkout.Session | Stripe.Charge;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      const session = event.data.object;
      if (session.mode !== "payment" || session.client_reference_id !== session.metadata?.buyer ||
          session.currency !== "usd" || session.amount_subtotal !== COURSE_CENTS) return invalid();
      object = session;
      action = event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired"
        ? "failed" : session.payment_status === "paid" ? "paid" : "pending";
      if (action !== "failed") {
        // The tax-exclusive catalog price is fixed. Only Stripe Tax can add to it.
        const totals = session.total_details;
        if (!session.automatic_tax?.enabled || session.automatic_tax.status !== "complete" ||
            !totals || totals.amount_discount !== 0 || (totals.amount_shipping ?? 0) !== 0 ||
            !Number.isSafeInteger(totals.amount_tax) || totals.amount_tax < 0 ||
            session.amount_total !== COURSE_CENTS + totals.amount_tax) return invalid();
      }
      break;
    }
    case "charge.refunded":
      object = event.data.object;
      if (!object.refunded) return;
      action = "refunded";
      break;
    default:
      return;
  }
  const { buyer, course, attempt } = object.metadata ?? {};
  const payment = typeof object.payment_intent === "string" ? object.payment_intent : object.payment_intent?.id;
  if (course !== COURSE_ID || !buyer || !/^[a-f0-9]{64}$/.test(buyer) || !attempt) return invalid();
  if ((action === "paid" || action === "refunded") && !payment) return invalid();
  await db.eval(RECORD, [purchaseKey(buyer)], [action, attempt, payment ?? ""]);
}
