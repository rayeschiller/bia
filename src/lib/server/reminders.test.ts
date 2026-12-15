import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateVAPIDKeys } from "web-push";
import { practiceCalendar, validTime } from "../reminders";
import { nextPractice, parseReminder, pushConfig } from "./reminders";

vi.mock("@/auth", () => ({ currentUserId: async () => null }));
const { GET: cron } = await import("@/app/api/cron/practice/route");
const { PUT } = await import("@/app/api/reminders/route");
afterEach(() => vi.unstubAllEnvs());

describe("daily practice", () => {
  const timeZone = "America/Los_Angeles";
  const next = (now: string, time = "19:00") => new Date(nextPractice({ time, timeZone }, Date.parse(now))).toISOString();

  it("schedules the next future local time and adjusts for daylight saving", () => {
    expect(next("2026-03-08T02:59Z")).toBe("2026-03-08T03:00:00.000Z");
    expect(next("2026-03-08T03:00Z")).toBe("2026-03-09T02:00:00.000Z");
    expect(next("2026-11-01T02:00Z")).toBe("2026-11-02T03:00:00.000Z");
    expect(next("2026-11-01T08:30Z", "01:30")).toBe("2026-11-02T09:30:00.000Z");
    expect(next("2026-03-08T08:00Z", "02:30")).toBe("2026-03-08T10:30:00.000Z");
  });

  it("creates a daily calendar alarm with a clean link and a local start date", () => {
    const ics = practiceCalendar("08:45", "https://bia.example/?source=ig", new Date(2026, 11, 31, 9, 0));
    expect(ics).toContain("DTSTART:20270101T084500\r\n");
    expect(ics).toContain("RRULE:FREQ=DAILY\r\n");
    expect(ics).toContain("ACTION:DISPLAY\r\nTRIGGER:PT0S");
    expect(ics).toContain("URL:https://bia.example/\r\n");
    expect(ics).not.toContain("source=ig");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(practiceCalendar("22:10", "https://bia.example", new Date(2026, 0, 1))).toContain("DTSTART:20260101T221000");
    for (const bad of ["24:00", "7:00", "19:61", "19:00\r\nURL:other", null]) expect(validTime(bad)).toBe(false);
  });

  it("accepts a browser key pair and rejects invalid endpoints and schedules", () => {
    const keys = { p256dh: generateVAPIDKeys().publicKey, auth: randomBytes(16).toString("base64url") };
    const subscription = { endpoint: "https://web.push.apple.com/unique", keys };
    const input = { time: "19:15", timeZone: "Asia/Kathmandu", subscription };
    expect(parseReminder(input)).toEqual(input);
    for (const endpoint of ["http://web.push.apple.com/abc", "https://example.org/", "https://fcm.googleapis.com.example.org/1"]) {
      expect(parseReminder({ ...input, subscription: { ...subscription, endpoint } })).toBeNull();
    }
    expect(parseReminder({ ...input, timeZone: "Fake/Place" })).toBeNull();
    expect(parseReminder({ ...input, subscription: { ...subscription, keys: {} } })).toBeNull();
    expect(parseReminder({ ...input, time: "25:00" })).toBeNull();
  });

  it("requires a configured sender, a signed-in learner and the scheduler secret", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(pushConfig()).toBeNull();
    const req = new Request("https://bia.example/api/cron/practice");
    expect((await cron(req)).status).toBe(401);
    const { publicKey, privateKey } = generateVAPIDKeys();
    for (const [name, value] of Object.entries({
      AUTH_SECRET: "fake", AUTH_GOOGLE_ID: "fake", AUTH_GOOGLE_SECRET: "fake",
      KV_REST_API_URL: "https://redis.invalid", KV_REST_API_TOKEN: "fake",
      BIA_WEB_PUSH: "1", VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey,
      VAPID_SUBJECT: "https://bia.example", CRON_SECRET: randomBytes(32).toString("hex"),
      BIA_SITE_URL: "https://bia.example",
    })) vi.stubEnv(name, value);
    expect(pushConfig()?.publicKey).toBe(publicKey);
    expect((await cron(req)).status).toBe(401);
    const put = (origin: string) => PUT(new Request("https://bia.example/api/reminders", { method: "PUT", headers: { origin } }));
    expect((await put("https://elsewhere.example")).status).toBe(403);
    expect((await put("https://bia.example")).status).toBe(401);
  });
});
