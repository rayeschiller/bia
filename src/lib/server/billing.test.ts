import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFile, execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { promisify } from "node:util";
import { Redis, type UpstashRequest, type UpstashResponse } from "@upstash/redis";
import type Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { send } from "@vercel/queue";
import { COURSE_ID } from "../course";
import { deliverReminders, readReminder, removeReminder, saveReminder, scheduleBackup } from "./reminders";
import { buyerId, courseAccess, freeAccess, grantKey, hasFullAccess, ownerStatus, purchaseKey } from "./access";
import { billingConfig, checkout, stripeClient } from "./billing";
import { getKV } from "./progressStore";
import { currentAccount } from "@/auth";
import { POST as webhook } from "@/app/api/stripe/webhook/route";
import { POST as createCheckout } from "@/app/api/checkout/route";
import { changeAccess } from "@/app/(tabs)/settings/free-access/actions";

vi.mock("@/auth", () => ({ currentAccount: vi.fn() }));
const requestOrigin = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ headers: async () => ({ get: requestOrigin }) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@vercel/queue", () => ({ send: vi.fn() }));
vi.mock("./progressStore", () => ({ getKV: vi.fn() }));
vi.mock("web-push", async (original) => ({ ...await original<typeof import("web-push")>(), sendNotification: vi.fn() }));

const origin = "https://bia.example";
const owner = { sub: "owner-id", email: "Owner@example.com", verified: true };
const recipient = { sub: "recipient-id", email: "friend@example.com", verified: true };
function grantForm(action: string, email: string) {
  const form = new FormData();
  form.set("email", email);
  form.set("action", action);
  return changeAccess(null, form);
}
const secret = "whsec_" + randomBytes(24).toString("hex");
const key = ["rk", "test", "fixture"].join("_");
const priceId = "price_fixture";
const sub = randomUUID();
const buyer = buyerId(sub);
const attempt = `v2_${randomUUID()}`;
const learnerAccount = (sub: string) => ({ sub, email: null, verified: false });
const metadata = { course: COURSE_ID, buyer, attempt };
const session = {
  mode: "payment", payment_status: "paid", currency: "usd", amount_subtotal: 999, amount_total: 999,
  automatic_tax: { enabled: true, status: "complete" },
  total_details: { amount_tax: 0, amount_discount: 0, amount_shipping: 0 },
  client_reference_id: buyer, metadata, payment_intent: "pi_fixture",
};
const apiRequest = (site: string) => new Request(origin + "/api/checkout", { method: "POST", headers: { origin: site } });

function event(type: string, object: unknown, live = false, signer = secret) {
  const payload = JSON.stringify({ id: "evt_fixture", type, livemode: live, data: { object } });
  const signature = stripeClient(key).webhooks.generateTestHeaderString({ payload, secret: signer });
  return webhook(new Request(origin + "/api/stripe/webhook", { method: "POST", body: payload, headers: { "stripe-signature": signature } }));
}

const price = {
  id: priceId, tax_behavior: "exclusive", type: "one_time",
  product: { metadata: { course: COURSE_ID }, tax_code: "txcd_20060058" },
};
const hosted = {
  ...session, url: "https://checkout.stripe.com/test", livemode: false,
  line_items: { data: [{ price }] },
};
const create = vi.fn().mockResolvedValue(hosted);
const stripe = { checkout: { sessions: { create } } } as unknown as Stripe;
const evaluate = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  requestOrigin.mockReturnValue(origin);
  vi.stubEnv("BIA_STRIPE_MODE", undefined);
  vi.stubEnv("BIA_OWNER_EMAIL", undefined);
  for (const [name, value] of Object.entries({
    AUTH_SECRET: "fixture", AUTH_GOOGLE_ID: "fixture", AUTH_GOOGLE_SECRET: "fixture",
    KV_REST_API_URL: "https://redis.invalid", KV_REST_API_TOKEN: "fixture",
    BIA_SITE_URL: origin, STRIPE_SECRET_KEY: key, STRIPE_PRICE_ID: priceId, STRIPE_WEBHOOK_SECRET: secret, VERCEL_ENV: "preview",
  })) vi.stubEnv(name, value);
  vi.mocked(getKV).mockReturnValue({ eval: evaluate } as unknown as Redis);
  vi.mocked(currentAccount).mockResolvedValue(learnerAccount(sub));
});
afterEach(() => vi.unstubAllEnvs());

describe("owner and free course access", () => {
  it("requires a verified Google email and keeps owners out of checkout", async () => {
    vi.mocked(currentAccount).mockResolvedValue(owner);
    expect(await ownerStatus()).toBeNull();
    vi.stubEnv("BIA_OWNER_EMAIL", "owner@example.com");
    expect(await ownerStatus()).toBe("owner");
    expect(await courseAccess()).toBe("owner");
    expect(await (await createCheckout(apiRequest(origin))).json()).toEqual({ url: "/unlock" });
    vi.mocked(currentAccount).mockResolvedValue({ ...owner, verified: false });
    expect(await ownerStatus()).toBe("verify");
    expect(await (await createCheckout(apiRequest(origin))).json()).toEqual({ url: "/unlock" });
    expect(hasFullAccess("verify")).toBe(false);
    expect(evaluate).not.toHaveBeenCalled();
  });

  it("denies direct edits by guests, learners, stale sessions and other origins", async () => {
    vi.stubEnv("BIA_OWNER_EMAIL", owner.email);
    const hsetnx = vi.fn().mockResolvedValue(1);
    const hdel = vi.fn().mockResolvedValue(1);
    vi.mocked(getKV).mockReturnValue({ hsetnx, hdel } as unknown as Redis);
    for (const user of [null, recipient, { ...owner, verified: false }, { ...owner, email: null }]) {
      vi.mocked(currentAccount).mockResolvedValue(user);
      expect((await grantForm("add", recipient.email)).ok).toBe(false);
      expect((await grantForm("remove", recipient.email)).ok).toBe(false);
    }
    vi.mocked(currentAccount).mockResolvedValue(owner);
    requestOrigin.mockReturnValueOnce("https://elsewhere.example").mockReturnValueOnce(null);
    expect((await grantForm("add", recipient.email)).ok).toBe(false);
    expect((await grantForm("remove", recipient.email)).ok).toBe(false);
    for (const email of [owner.email, "", "bad @example.com", "a@b..com", "a@b.com,c@d.com"]) {
      expect((await grantForm("add", email)).ok).toBe(false);
    }
    expect((await grantForm("owner", recipient.email)).ok).toBe(false);
    expect(hsetnx).not.toHaveBeenCalled();
    expect(hdel).not.toHaveBeenCalled();
    expect((await grantForm("add", " Friend@EXAMPLE.com ")).ok).toBe(true);
    expect(hsetnx).toHaveBeenCalledWith(grantKey(), recipient.email, "unclaimed");
  });

  it("rejects a removed grant during the first claim and fails closed on storage errors", async () => {
    const db = { hget: vi.fn().mockResolvedValue("unclaimed"), eval: vi.fn().mockResolvedValue(0) };
    expect(await freeAccess(db as unknown as Redis, recipient)).toBeNull();
    db.hget.mockRejectedValue(new Error("offline"));
    vi.mocked(getKV).mockReturnValue(db as unknown as Redis);
    vi.mocked(currentAccount).mockResolvedValue(recipient);
    expect(await courseAccess()).toBe("error");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await createCheckout(apiRequest(origin))).status).toBe(502);
    log.mockRestore();
  });
});

describe("one-time Stripe Checkout", () => {
  it("runs only test payments on a public beta and separates them from live access", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("BIA_STRIPE_MODE", "test");
    expect(billingConfig()?.origin).toBe(origin);
    const betaOrder = purchaseKey(buyer);
    expect(betaOrder).toContain(":test:");
    await event("checkout.session.completed", session, true);
    expect(evaluate).not.toHaveBeenCalled();
    await event("checkout.session.completed", session, false);
    expect(evaluate).toHaveBeenCalledOnce();
    vi.stubEnv("STRIPE_SECRET_KEY", ["rk", "live", "fixture"].join("_"));
    expect(billingConfig()).toBeNull();
    vi.stubEnv("BIA_STRIPE_MODE", "live");
    expect(purchaseKey(buyer)).not.toBe(betaOrder);
    expect(billingConfig()?.origin).toBe(origin);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(billingConfig()).toBeNull();
  });

  it("requires a same-origin signed-in buyer and a matching Stripe environment", async () => {
    expect((await createCheckout(apiRequest("https://elsewhere.example"))).status).toBe(403);
    vi.mocked(currentAccount).mockResolvedValue(null);
    expect((await createCheckout(apiRequest(origin))).status).toBe(401);
    expect(await courseAccess()).toBe("guest");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(billingConfig()).toBeNull();
    expect((await createCheckout(apiRequest(origin))).status).toBe(503);
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect(billingConfig()).toBeNull();
  });

  it("sets the amount and buyer on the server and refuses a second checkout", async () => {
    evaluate.mockResolvedValueOnce(attempt).mockResolvedValueOnce("pending").mockResolvedValueOnce("paid");
    const db = getKV()!;
    await checkout(db, stripe, sub, origin, priceId);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      mode: "payment", client_reference_id: buyer, metadata, payment_intent_data: { metadata },
      branding_settings: { display_name: "Bia" },
      automatic_tax: { enabled: true }, line_items: [{ quantity: 1, price: priceId }],
    }), { idempotencyKey: `bia-${attempt}` });
    expect(JSON.stringify(create.mock.calls)).not.toContain(sub);
    expect(await checkout(db, stripe, sub, origin, priceId)).toEqual({ url: "/unlock" });
    expect(await checkout(db, stripe, sub, origin, priceId)).toEqual({ url: "/unlock" });
    expect(create).toHaveBeenCalledOnce();
  });

  it("refuses to send buyers to the wrong price or a subscription", async () => {
    evaluate.mockResolvedValueOnce(attempt).mockResolvedValueOnce(attempt);
    create.mockResolvedValueOnce({ ...hosted, amount_subtotal: 1999 });
    await expect(checkout(getKV()!, stripe, sub, origin, priceId)).rejects.toThrow();
    create.mockResolvedValueOnce({ ...hosted, line_items: { data: [{ price: { ...price, type: "recurring" } }] } });
    await expect(checkout(getKV()!, stripe, sub, origin, priceId)).rejects.toThrow();
  });

  it("keeps pre-branding retries identical to their original Stripe request", async () => {
    const original = randomUUID();
    evaluate.mockResolvedValueOnce(original);
    await checkout(getKV()!, stripe, sub, origin, priceId);
    expect(create.mock.calls[0][0]).not.toHaveProperty("branding_settings");
    expect(create.mock.calls[0][1]).toEqual({ idempotencyKey: `bia-${original}` });
  });

  it("accepts applicable Stripe Tax on top of $9.99 only after tax is calculated", async () => {
    const taxed = { ...session, amount_total: 1084, total_details: { ...session.total_details, amount_tax: 85 } };
    const type = "checkout.session.completed";
    await event(type, { ...taxed, amount_subtotal: 950 });
    await event(type, { ...taxed, amount_total: 1085 });
    await event(type, { ...taxed, automatic_tax: { enabled: true, status: "failed" } });
    expect(evaluate).not.toHaveBeenCalled();
    await event(type, taxed);
    expect(evaluate.mock.calls[0][2][0]).toBe("paid");
  });

  it("rejects a bad signature and ignores unrelated, mispriced or wrong-mode sessions", async () => {
    const type = "checkout.session.completed";
    expect((await event(type, session, false, "invalid")).status).toBe(400);
    await event(type, session, true);
    expect((await event(type, { ...session, metadata: { ...metadata, course: "other" } })).status).toBe(200);
    expect((await event(type, { ...session, amount_total: 1 })).status).toBe(503);
    await event(type, { ...session, client_reference_id: "another" });
    await event(type, { ...session, currency: "eur" });
    await event("charge.refunded", { ...session, refunded: false });
    expect(evaluate).not.toHaveBeenCalled();
  });

  it("only requests fulfillment for paid sessions, including delayed success", async () => {
    await event("checkout.session.completed", { ...session, payment_status: "unpaid" });
    await event("checkout.session.async_payment_succeeded", session);
    await event("checkout.session.async_payment_failed", session);
    await event("charge.refunded", { ...session, refunded: true });
    expect(evaluate.mock.calls.map((call) => call[2][0])).toEqual(["pending", "paid", "failed", "refunded"]);
    expect(evaluate.mock.calls.every((call) => call[1][0] === purchaseKey(buyer))).toBe(true);
  });

  it("asks Stripe to retry when the order cannot be saved", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    evaluate.mockRejectedValueOnce(new Error("offline"));
    expect((await event("checkout.session.completed", session)).status).toBe(503);
    log.mockRestore();
  });
});

// Optional local integration tests. The SDK generates its normal command arrays,
// but we send them to a disposable Redis Unix socket, never the project's database.
const socket = process.env.BIA_TEST_REDIS_SOCKET;
// Only the explicitly requested smoke test reads real Stripe test credentials.
const verifyStripe = process.env.BIA_VERIFY_STRIPE_TEST === "1";
const testKey = verifyStripe && process.env.STRIPE_SECRET_KEY;
const testPrice = verifyStripe && process.env.STRIPE_PRICE_ID;
const listenerSecret = verifyStripe && process.env.STRIPE_WEBHOOK_SECRET;
describe.runIf(socket)("Redis payment and scheduler transitions", () => {
  const db = new Redis({
    request: async <T>({ body }: UpstashRequest) => {
      const execute = (args: unknown[]) => ({
        result: JSON.parse(execFileSync("redis-cli", ["-s", socket!, "--json", ...args.map(String)], { encoding: "utf8" })),
      });
      const commands = body as unknown[][];
      return (Array.isArray(commands[0]) ? commands.map(execute) : execute(commands)) as UpstashResponse<T>;
    },
  });

  it("protects progress against stale Redis writes", async () => {
    const { writeProgress, readProgress } = await vi.importActual<typeof import("./progressStore")>("./progressStore");
    const { defaultProgress } = await import("../progress/core");
    const id = randomUUID();
    const first = await writeProgress(db, id, defaultProgress(), undefined);
    expect(first).toBeTruthy();
    expect(await writeProgress(db, id, defaultProgress(), undefined)).toBeNull();
    const next = await writeProgress(db, id, { ...defaultProgress(), xp: 20 }, first!.updatedAt);
    expect(next).toBeTruthy();
    expect(await writeProgress(db, id, defaultProgress(), first!.updatedAt)).toBeNull();
    expect((await readProgress(db, id))?.xp).toBe(20);
  });

  it("gives free access only to the verified recipient, then revokes it independently of payments", async () => {
    vi.mocked(getKV).mockReturnValue(db);
    vi.stubEnv("BIA_OWNER_EMAIL", owner.email);
    vi.mocked(currentAccount).mockResolvedValue(owner);
    expect((await grantForm("add", recipient.email)).ok).toBe(true);
    expect(await db.hkeys(grantKey())).toContain(recipient.email);
    vi.mocked(currentAccount).mockResolvedValue({ ...recipient, verified: false });
    expect(await courseAccess()).toBe("verify");
    expect(await (await createCheckout(apiRequest(origin))).json()).toEqual({ url: "/unlock" });
    expect(await db.hget(grantKey(), recipient.email)).toBe("unclaimed");
    vi.mocked(currentAccount).mockResolvedValue(recipient);
    expect(await courseAccess()).toBe("gift");
    expect(hasFullAccess(await courseAccess())).toBe(true);
    expect(await ownerStatus()).toBeNull();
    expect(await (await createCheckout(apiRequest(origin))).json()).toEqual({ url: "/unlock" });
    expect(await db.exists(purchaseKey(buyerId(recipient.sub)))).toBe(0);
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("BIA_STRIPE_MODE", "live");
    expect(await courseAccess()).toBe("free");
    vi.stubEnv("BIA_STRIPE_MODE", "test");
    vi.mocked(currentAccount).mockResolvedValue(owner);
    expect((await grantForm("add", recipient.email)).message).toContain("already");
    vi.mocked(currentAccount).mockResolvedValue({ ...recipient, sub: "different-id" });
    expect(await courseAccess()).toBe("free");
    vi.mocked(currentAccount).mockResolvedValue(owner);
    expect((await grantForm("remove", recipient.email)).ok).toBe(true);
    vi.mocked(currentAccount).mockResolvedValue(recipient);
    expect(await courseAccess()).toBe("free");
    const order = purchaseKey(buyerId(recipient.sub));
    await db.hset(order, { state: "paid" });
    vi.mocked(currentAccount).mockResolvedValue(owner);
    await grantForm("add", recipient.email);
    await grantForm("remove", recipient.email);
    vi.mocked(currentAccount).mockResolvedValue(recipient);
    expect(await courseAccess()).toBe("paid");
  });

  it.runIf(verifyStripe)("creates a Stripe test checkout and verifies signed expiration, purchase and refund events", async () => {
    if (!testKey || !/^[rs]k_test_/.test(testKey) || !testPrice || !listenerSecret) {
      throw new Error("Supply a test-only Stripe key, Price ID and local listener secret.");
    }
    const learner = randomUUID();
    vi.mocked(currentAccount).mockResolvedValue(learnerAccount(learner));
    vi.mocked(getKV).mockReturnValue(db);
    vi.stubEnv("STRIPE_SECRET_KEY", testKey);
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", listenerSecret);
    vi.stubEnv("STRIPE_PRICE_ID", testPrice);
    vi.stubEnv("BIA_SITE_URL", "http://localhost:3000");
    const stripe = stripeClient(testKey);
    const server = createServer(async (req, res) => {
      if (req.method !== "POST" || req.url !== "/api/stripe/webhook") {
        res.writeHead(404).end();
        return;
      }
      const parts: Buffer[] = [];
      for await (const chunk of req) parts.push(chunk);
      const result = await webhook(new Request("http://localhost/api/stripe/webhook", {
        method: "POST", body: Buffer.concat(parts).toString("utf8"),
        headers: { "stripe-signature": String(req.headers["stripe-signature"] ?? "") },
      }));
      res.writeHead(result.status).end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Local webhook server unavailable");
    const env = { ...process.env, STRIPE_API_KEY: testKey };
    const listener = spawn("stripe", [
      "listen", "--latest", "--skip-update", "--events", "checkout.session.expired,checkout.session.completed,charge.refunded",
      "--forward-to", `http://127.0.0.1:${address.port}/api/stripe/webhook`,
    ], { env });
    try {
      let ready = false;
      let tail = "";
      const check = (data: Buffer) => {
        if (ready) return;
        const output = tail + data.toString();
        ready = output.includes(listenerSecret);
        // The CLI may print its banner and signing secret in separate chunks.
        tail = output.slice(-listenerSecret.length);
      };
      listener.stdout.on("data", check);
      listener.stderr.on("data", check);
      await vi.waitUntil(() => {
        if (listener.exitCode !== null) throw new Error(`Stripe listener exited with code ${listener.exitCode}`);
        return ready;
      }, { timeout: 30000, interval: 200 });
      const ref = buyerId(learner);
      async function start() {
        const response = await createCheckout(apiRequest("http://localhost:3000"));
        expect(response.status).toBe(200);
        const { url } = await response.json();
        const sessionId = new URL(url).pathname.split("/").pop();
        if (!sessionId?.startsWith("cs_test_")) throw new Error("Expected a test Checkout Session");
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (session.livemode || session.client_reference_id !== ref || !session.metadata?.attempt) {
          throw new Error("Unexpected test session owner");
        }
        expect(session.amount_subtotal).toBe(999);
        expect(session.branding_settings?.display_name).toBe("Bia");
        expect(session.automatic_tax?.enabled).toBe(true);
        return session;
      }
      const session = await start();
      expect(await courseAccess()).toBe("free");
      await stripe.checkout.sessions.expire(session.id);
      await vi.waitFor(async () => expect(await courseAccess()).toBe("failed"), { timeout: 20000, interval: 350 });

      // Adapt the payment steps of Stripe CLI's checkout.session.completed
      // fixture to the app's own test session, avoiding extra catalog objects.
      // https://github.com/stripe/stripe-cli/blob/master/pkg/fixtures/triggers/checkout.session.completed.json
      const retry = await start();
      expect(retry.id).not.toBe(session.id);
      const page = `/v1/payment_pages/${retry.id}`;
      const fixture = {
        _meta: { template_version: 0 },
        fixtures: [
          { name: "page", method: "get", path: page },
          { name: "method", method: "post", path: "/v1/payment_methods", params: {
            type: "card", card: { token: "tok_visa" },
            billing_details: { name: "Bia Test", email: "bia-test@example.com",
              address: { line1: "510 Townsend St", city: "San Francisco", state: "CA", postal_code: "94103", country: "US" } },
          } },
          { name: "complete", method: "post", path: `${page}/confirm`,
            params: { payment_method: "${method:id}", expected_amount: 999 } },
        ],
      };
      await promisify(execFile)("stripe", [
        "trigger", "checkout.session.completed", "--raw", JSON.stringify(fixture),
      ], { env, timeout: 30000 });
      await vi.waitFor(async () => expect(await courseAccess()).toBe("paid"), { timeout: 20000, interval: 350 });
      vi.mocked(currentAccount).mockResolvedValueOnce(learnerAccount(randomUUID()));
      expect(await courseAccess()).toBe("free");
      const id = await db.hget<string>(purchaseKey(ref), "payment");
      if (!id) throw new Error("Missing synthetic payment");
      const paid = await stripe.paymentIntents.retrieve(id);
      if (paid.livemode || paid.amount_received !== 999 || paid.currency !== "usd" ||
          paid.metadata.attempt !== retry.metadata?.attempt || paid.metadata.buyer !== ref || paid.metadata.course !== COURSE_ID) {
        throw new Error("Refusing to refund anything except this run's own test payment");
      }
      await stripe.refunds.create({ payment_intent: id });
      await vi.waitFor(async () => expect(await courseAccess()).toBe("free"), { timeout: 20000, interval: 350 });
    } finally {
      listener.kill();
      server.close();
    }
  }, 135000);

  it("shows delayed payment failure and allows a fresh attempt without replaying the old one", async () => {
    const account = randomUUID();
    vi.mocked(getKV).mockReturnValue(db);
    vi.mocked(currentAccount).mockResolvedValue(learnerAccount(account));
    await checkout(db, stripe, account, origin, priceId);
    const meta = create.mock.calls[0][0].metadata;
    const pending = { ...session, payment_status: "unpaid", metadata: meta, client_reference_id: meta.buyer };
    await event("checkout.session.completed", pending);
    expect(await courseAccess()).toBe("pending");
    await event("checkout.session.async_payment_failed", pending);
    await event("checkout.session.completed", pending);
    expect(await courseAccess()).toBe("failed");
    await checkout(db, stripe, account, origin, priceId);
    expect(create.mock.calls[1][0].metadata.attempt).not.toBe(meta.attempt);
    await event("checkout.session.expired", pending);
    expect(await courseAccess()).toBe("free");
  });

  it("restores a purchase across sessions and handles webhook races and refunds", async () => {
    vi.mocked(getKV).mockReturnValue(db);
    const start = () => checkout(db, stripe, sub, origin, priceId);
    await Promise.all([start(), start()]);
    const meta = create.mock.calls[0][0].metadata;
    expect(create.mock.calls[0][0].branding_settings).toEqual({ display_name: "Bia" });
    expect(meta).toEqual(create.mock.calls[1][0].metadata);
    const paid = { ...session, metadata: meta };
    const pending = { ...paid, payment_status: "unpaid" };
    await event("checkout.session.completed", pending);
    expect(await courseAccess()).toBe("pending");
    await event("checkout.session.async_payment_succeeded", paid);
    await event("checkout.session.completed", pending);
    expect(await courseAccess()).toBe("paid");
    expect(await start()).toEqual({ url: "/unlock" });
    vi.mocked(currentAccount).mockResolvedValueOnce(learnerAccount("another"));
    expect(await courseAccess()).toBe("free");
    await event("charge.refunded", { ...paid, refunded: true });
    await event("checkout.session.completed", paid);
    expect(await courseAccess()).toBe("free");
    await start();
    const next = { ...session, metadata: create.mock.calls[2][0].metadata, payment_intent: "pi_next" };
    await event("checkout.session.completed", next);
    await event("charge.refunded", { ...paid, refunded: true });
    expect(await courseAccess()).toBe("paid");
  });

  it("reschedules once, ignores concurrent sends, and removes stale devices", async () => {
    const vapid = { ...generateVAPIDKeys(), subject: origin };
    const input = { time: "09:30", timeZone: "Asia/Tehran", subscription: { endpoint: "https://web.push.apple.com/fixture", keys: { auth: "fake", p256dh: "fake" } } };
    const now = Date.parse("2026-11-02T06:00Z");
    await saveReminder(db, buyer, input, now - 60000);
    expect(await readReminder(db, buyer)).toEqual({ time: input.time, timeZone: input.timeZone });
    const run = () => deliverReminders(db, vapid, now);
    await Promise.all([run(), run()]);
    expect(sendNotification).toHaveBeenCalledOnce();
    vi.mocked(sendNotification).mockRejectedValueOnce({ statusCode: 410 });
    expect(await deliverReminders(db, vapid, now + 86400000)).toMatchObject({ expired: 1 });
    expect(await readReminder(db, buyer)).toBeNull();
    await saveReminder(db, buyer, input, now);
    await removeReminder(db, buyer);
    expect(await readReminder(db, buyer)).toBeNull();
  });

  it("backs up 7 PM Pacific, checks the phone and reschedules across DST without duplicate alerts", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("BIA_WEB_PUSH", "1");
    const id = buyerId(randomUUID());
    const vapid = { ...generateVAPIDKeys(), subject: origin };
    const endpoint = "https://web.push.apple.com/fixture";
    const input = { time: "19:00", timeZone: "America/Los_Angeles", subscription: { endpoint, keys: { auth: "fake", p256dh: "fake" } } };
    const due = Date.parse("2026-11-01T02:00Z");
    const clock = vi.spyOn(Date, "now").mockReturnValue(due - 60000);
    try {
      await saveReminder(db, id, input);
      expect(await readReminder(db, id, "")).toMatchObject({ thisDevice: false });
      expect(await readReminder(db, id, createHash("sha256").update(endpoint).digest("hex"))).toMatchObject({ thisDevice: true });
      expect(send).toHaveBeenCalledWith("bia-daily-practice", { due }, expect.objectContaining({ delaySeconds: 62 }));
      await Promise.all([deliverReminders(db, vapid, due), deliverReminders(db, vapid, due + 2000)]);
      expect(sendNotification).toHaveBeenCalledOnce();
      await scheduleBackup(db, due + 2000);
      expect(send).toHaveBeenLastCalledWith("bia-daily-practice", { due: due + 25 * 3600000 }, expect.anything());
      await removeReminder(db, id);
      await scheduleBackup(db);
      expect(send).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });

  it("limits the preview to two queued days, isolates devices and honors cancellation", async () => {
    vi.stubEnv("BIA_PREVIEW_REMINDERS", "1");
    const deployment = randomUUID();
    vi.stubEnv("VERCEL_DEPLOYMENT_ID", deployment);
    const id = buyerId(randomUUID());
    const vapid = { ...generateVAPIDKeys(), subject: origin };
    const input = { time: "18:00", timeZone: "UTC", subscription: { endpoint: "https://web.push.apple.com/preview", keys: { auth: "fake", p256dh: "fake" } } };
    const now = Date.now();
    await saveReminder(db, id, input, now);
    const calls = vi.mocked(send).mock.calls;
    expect(calls).toHaveLength(2);
    const times = calls.map((c) => (c[1] as { due: number }).due);
    expect(times[1] - times[0]).toBe(86400000);
    expect(JSON.stringify(calls)).not.toContain("apple.com");
    vi.stubEnv("VERCEL_DEPLOYMENT_ID", randomUUID());
    expect(await readReminder(db, id)).toBeNull();
    vi.stubEnv("VERCEL_DEPLOYMENT_ID", deployment);
    expect(await readReminder(db, id)).toMatchObject({ time: "18:00" });
    await deliverReminders(db, vapid, times[0] + 1000);
    expect(sendNotification).toHaveBeenCalledOnce();
    await removeReminder(db, id);
    await deliverReminders(db, vapid, times[1] + 1000);
    expect(sendNotification).toHaveBeenCalledOnce();
  });

  it("keeps tonight's reminder when yesterday's arrives just past midnight", async () => {
    const vapid = { ...generateVAPIDKeys(), subject: origin };
    const input = { time: "23:59", timeZone: "UTC", subscription: { endpoint: "https://web.push.apple.com/fixture", keys: { auth: "fake", p256dh: "fake" } } };
    const id = buyerId(randomUUID());
    const midnight = Date.parse("2026-11-03T00:00Z");
    await saveReminder(db, id, input, midnight - 120000);
    expect(await deliverReminders(db, vapid, midnight)).toMatchObject({ sent: 1 });
    expect(await deliverReminders(db, vapid, midnight + 86400000 - 60000)).toMatchObject({ sent: 1 });
    await removeReminder(db, id);
  });
});
