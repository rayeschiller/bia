import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { cookies } from "next/headers";
import { after } from "next/server";
import { sendNotification } from "web-push";
import { currentUserId } from "@/auth";
import { buyerId } from "@/lib/server/access";
import { getKV } from "@/lib/server/progressStore";
import { parseReminder, previewReminders, pushConfig, readReminder, removeReminder, saveReminder } from "@/lib/server/reminders";

export const maxDuration = 30;

async function reminderOwner() {
  if (!previewReminders()) return currentUserId();
  const jar = await cookies();
  const name = "__Host-bia-preview-device";
  const existing = jar.get(name)?.value;
  if (existing && /^[0-9a-f-]{36}$/.test(existing)) return existing;
  const id = randomUUID();
  jar.set(name, id, { secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 3 * 86400 });
  return id;
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function handle(req: Request) {
  const db = getKV();
  const config = pushConfig();
  if (!db || !config) return json(null, 503);
  const origin = previewReminders() ? new URL(req.url).origin : process.env.BIA_SITE_URL || new URL(req.url).origin;
  if (req.method !== "GET" && req.headers.get("origin") !== origin) {
    return json(null, 403);
  }
  const sub = await reminderOwner();
  if (!sub) return json(null, 401);
  const id = buyerId(sub);
  try {
    if (req.method === "GET") return json(await readReminder(db, id, req.headers.get("X-Bia-Device") ?? ""));
    if (req.method === "DELETE") {
      await removeReminder(db, id);
      return json(null);
    }
    if (Number(req.headers.get("content-length")) > 4096) return json(null, 413);
    const text = await req.text();
    if (Buffer.byteLength(text) > 4096) return json(null, 413);
    let value;
    try { value = JSON.parse(text); } catch { return json(null, 400); }
    const reminder = parseReminder(value);
    if (!reminder) return json(null, 400);
    if (req.method === "POST") {
      // Do not opt the device in to daily reminders just to test delivery.
      const key = `bia:push-test:${buyerId(reminder.subscription.endpoint)}`;
      if (!await db.set(key, "1", { nx: true, ex: 30 })) return json(null, 429);
      after(async () => {
        await delay(10000);
        try {
          await sendNotification(reminder.subscription, "test", {
            vapidDetails: config, TTL: 120, timeout: 5000, topic: "bia-test",
          });
        } catch {
          console.error("Bia test notification could not be delivered");
        }
      });
      return json({ queued: true }, 202);
    }
    await saveReminder(db, id, reminder);
    return json({ time: reminder.time, timeZone: reminder.timeZone });
  } catch {
    return json(null, 503);
  }
}

export { handle as GET, handle as PUT, handle as POST, handle as DELETE };
