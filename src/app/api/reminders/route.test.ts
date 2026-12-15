import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { POST } from "./route";

const { schedule, set, identify } = vi.hoisted(() => ({
  schedule: vi.fn(), set: vi.fn(), identify: vi.fn(),
}));
vi.mock("next/server", () => ({ after: schedule }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: randomUUID() }) }) }));
vi.mock("@/auth", () => ({ currentUserId: identify }));
vi.mock("@/lib/server/progressStore", () => ({ getKV: () => ({ set }) }));
vi.mock("web-push", async (original) => ({ ...await original<typeof import("web-push")>(), sendNotification: vi.fn() }));

const origin = "https://preview.example";
const request = (site = origin) => new Request(origin + "/api/reminders", {
  method: "POST", headers: { origin: site }, body: JSON.stringify({
    time: "19:00", timeZone: "America/Los_Angeles", subscription: {
      endpoint: "https://web.push.apple.com/fixture",
      keys: { p256dh: generateVAPIDKeys().publicKey, auth: randomBytes(16).toString("base64url") },
    },
  }),
});
beforeEach(() => {
  vi.clearAllMocks();
  const keys = generateVAPIDKeys();
  for (const [name, value] of Object.entries({
    VERCEL_ENV: "preview", VERCEL_DEPLOYMENT_ID: "preview-test", BIA_PREVIEW_REMINDERS: "1",
    VAPID_SUBJECT: origin, VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey,
    KV_REST_API_URL: "https://redis.invalid", KV_REST_API_TOKEN: "fixture",
  })) vi.stubEnv(name, value);
  set.mockResolvedValue("OK");
});
afterEach(() => vi.unstubAllEnvs());

it("queues a single test after the response without signing up for daily reminders", async () => {
  expect((await POST(request())).status).toBe(202);
  expect(identify).not.toHaveBeenCalled();
  expect(schedule).toHaveBeenCalledOnce();
  expect(sendNotification).not.toHaveBeenCalled();
  expect(set).toHaveBeenCalledWith(expect.stringMatching(/^bia:push-test:/), "1", { nx: true, ex: 30 });
  set.mockResolvedValueOnce(null);
  expect((await POST(request())).status).toBe(429);
  expect(schedule).toHaveBeenCalledOnce();
});

it("rejects other origins and never enables anonymous preview notifications on production", async () => {
  expect((await POST(request("https://other.example"))).status).toBe(403);
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("BIA_WEB_PUSH", "");
  expect((await POST(request())).status).toBe(503);
  expect(schedule).not.toHaveBeenCalled();
});
