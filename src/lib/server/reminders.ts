import { createHash, createECDH, randomUUID } from "node:crypto";
import { Temporal } from "@js-temporal/polyfill";
import type { Redis } from "@upstash/redis";
import { sendNotification, type PushSubscription } from "web-push";
import { validTime, type Schedule } from "@/lib/reminders";
import { isSyncEnabled, redisCredentials } from "./env";

type Reminder = Schedule & { subscription: PushSubscription };
type StoredReminder = Reminder & { version: string };
// Short-lived phone previews use a per-browser identity, never a Google account.
export function previewReminders() {
  return process.env.VERCEL_ENV === "preview" && process.env.BIA_PREVIEW_REMINDERS === "1" &&
    !!process.env.VERCEL_DEPLOYMENT_ID && !!redisCredentials();
}

const prefix = () => previewReminders()
  ? `bia:practice:preview:${process.env.VERCEL_DEPLOYMENT_ID}`
  : `bia:practice:${process.env.VERCEL_ENV ?? "local"}`;
const queue = () => `${prefix()}:due`;
const record = (id: string) => `${prefix()}:${id}`;

export function pushConfig() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject, CRON_SECRET } = process.env;
  if (!previewReminders() && (process.env.BIA_WEB_PUSH !== "1" || !isSyncEnabled() || !CRON_SECRET || CRON_SECRET.length < 16)) return null;
  if (!publicKey || !privateKey || !subject || !/^(mailto:|https:\/\/)/.test(subject)) return null;
  try {
    const curve = createECDH("prime256v1");
    curve.setPrivateKey(Buffer.from(privateKey, "base64url"));
    if (curve.getPublicKey().toString("base64url") !== publicKey) return null;
    return { publicKey, privateKey, subject };
  } catch {
    return null;
  }
}

/** Construct each occurrence from a local date, avoiding 24-hour drift and repeated fall-back hours. */
export function nextPractice({ time, timeZone }: Schedule, now: number) {
  const local = Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(timeZone);
  const date = local.toPlainDate();
  const at = (day: Temporal.PlainDate) => day.toZonedDateTime({ timeZone, plainTime: time }).epochMilliseconds;
  const today = at(date);
  return today > now ? today : at(date.add({ days: 1 }));
}

/** Push delivery makes an outbound request. Accept only browser push providers. */
export function parseReminder(value: unknown): Reminder | null {
  if (!value || typeof value !== "object") return null;
  const { time, timeZone, subscription } = value as Partial<Reminder>;
  if (!validTime(time) || typeof timeZone !== "string" || timeZone.length > 64 || !/^[A-Za-z][\w+\-/]*$/.test(timeZone)) return null;
  const endpoint = subscription?.endpoint;
  const keys = subscription?.keys;
  if (typeof endpoint !== "string" || endpoint.length > 2048 || !keys ||
      typeof keys.p256dh !== "string" || !/^[\w-]{87}$/.test(keys.p256dh) ||
      typeof keys.auth !== "string" || !/^[\w-]{22}$/.test(keys.auth)) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash || url.pathname === "/") return null;
    if (!["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"].includes(url.hostname) &&
        !url.hostname.endsWith(".notify.windows.com")) return null;
    const curve = createECDH("prime256v1");
    curve.generateKeys();
    curve.computeSecret(Buffer.from(keys.p256dh, "base64url")); // reject invalid elliptic curve points
    nextPractice({ time, timeZone }, Date.now());
    return { time, timeZone, subscription: { endpoint: url.href, keys: { p256dh: keys.p256dh, auth: keys.auth } } };
  } catch {
    return null;
  }
}

export async function readReminder(db: Redis, id: string, device?: string) {
  const value = await db.hget<StoredReminder>(record(id), "data");
  if (!value) return null;
  const schedule = { time: value.time, timeZone: value.timeZone };
  if (device === undefined) return schedule;
  const fingerprint = createHash("sha256").update(value.subscription.endpoint).digest("hex");
  return { ...schedule, thisDevice: fingerprint === device };
}

// A delayed wake-up can run alongside cron. Neither the queue nor its logs need
// a subscription or a learner ID. Redis decides which reminders are still due.
export async function scheduleBackup(db: Redis, now = Date.now()) {
  if (process.env.VERCEL_ENV !== "production" || process.env.BIA_WEB_PUSH !== "1") return;
  const score = await db.eval(
    'local first = redis.call("ZRANGE", KEYS[1], 0, 0, "WITHSCORES"); return first[2]',
    [queue()], [],
  );
  if (score == null) return;
  const due = Number(score);
  const wake = Math.max(due, Math.ceil((now + 1000) / 60000) * 60000);
  const { send } = await import("@vercel/queue");
  await send("bia-daily-practice", { due }, {
    delaySeconds: Math.ceil((wake - now) / 1000) + 2,
    retentionSeconds: 3 * 86400,
    idempotencyKey: `practice-${wake}`,
  });
}

export async function saveReminder(db: Redis, id: string, reminder: Reminder, now = Date.now()) {
  const version = randomUUID();
  const first = nextPractice(reminder, now);
  const tx = db.multi()
    .hset(record(id), { version, data: JSON.stringify({ ...reminder, version }) })
    .zadd(queue(), { score: first, member: id });
  if (previewReminders()) {
    // Vercel cron only fires on production. Wake this protected preview at the
    // next two local times. Queue messages contain no device or account data.
    const { send } = await import("@vercel/queue");
    const second = nextPractice(reminder, first);
    await Promise.all([first, second].map((due) =>
      send("bia-preview-practice", { due }, {
        delaySeconds: Math.max(2, Math.ceil((due - Date.now()) / 1000) + 1),
        retentionSeconds: 3 * 86400,
        idempotencyKey: `${process.env.VERCEL_DEPLOYMENT_ID}-${due}`,
      })
    ));
    tx.expireat(record(id), Math.ceil(second / 1000) + 3600).expire(queue(), 3 * 86400);
  }
  await tx.exec();
  await scheduleBackup(db).catch(() => console.error("Practice backup scheduling failed"));
}

export async function removeReminder(db: Redis, id: string) {
  await db.multi().del(record(id)).zrem(queue(), id).exec();
}

// Advance before sending so overlapping cron invocations cannot send twice.
// A changed schedule, or a cancellation between read and claim, wins.
const CLAIM = `
  if redis.call("HGET", KEYS[1], "version") ~= ARGV[1] then return 0 end
  local due = tonumber(redis.call("ZSCORE", KEYS[2], ARGV[2]))
  if not due or due > tonumber(ARGV[3]) then return 0 end
  redis.call("ZADD", KEYS[2], ARGV[4], ARGV[2])
  if tonumber(ARGV[3]) - due > 3600000 then return 0 end
  return redis.call("SET", KEYS[3], "1", "EX", 172800, "NX") and 1 or 0
`;

const EXPIRE_DEVICE = `
  if redis.call("HGET", KEYS[1], "version") == ARGV[1] then
    redis.call("DEL", KEYS[1])
    redis.call("ZREM", KEYS[2], ARGV[2])
  end
  return 1
`;

export async function deliverReminders(db: Redis, vapidDetails: NonNullable<ReturnType<typeof pushConfig>>, now = Date.now()) {
  const due = await db.zrange<string[]>(queue(), 0, now, { byScore: true, offset: 0, count: 100 });
  const counts = { sent: 0, expired: 0, failed: 0 };
  async function deliver(id: string) {
    const reminder = await db.hget<StoredReminder>(record(id), "data");
    if (!reminder) return;
    // A 23:59 job can arrive just after midnight. Attribute it to the scheduled
    // date so it does not suppress the next evening's reminder.
    const local = Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(reminder.timeZone);
    const today = local.toPlainDate();
    const scheduled = today.toZonedDateTime({ timeZone: reminder.timeZone, plainTime: reminder.time });
    const day = scheduled.epochMilliseconds > now ? today.subtract({ days: 1 }) : today;
    const claimed = await db.eval(CLAIM, [record(id), queue(), `${record(id)}:sent:${day}`],
      [reminder.version, id, now, nextPractice(reminder, now)]);
    if (!claimed) return;
    try {
      await sendNotification(reminder.subscription, "practice", { vapidDetails, TTL: 3600, timeout: 5000, topic: "practice" });
      counts.sent++;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await db.eval(EXPIRE_DEVICE, [record(id), queue()], [reminder.version, id]);
        counts.expired++;
      } else counts.failed++;
    }
  }
  for (let i = 0; i < due.length; i += 10) await Promise.all(due.slice(i, i + 10).map(deliver));
  return counts;
}
