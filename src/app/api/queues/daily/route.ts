import { handleCallback } from "@vercel/queue";
import { getKV } from "@/lib/server/progressStore";
import { deliverReminders, scheduleBackup, pushConfig } from "@/lib/server/reminders";

export const maxDuration = 90;

const handlePractice = handleCallback(async () => {
  if (process.env.VERCEL_ENV !== "production" || process.env.BIA_WEB_PUSH !== "1") return;
  const db = getKV();
  const config = pushConfig();
  if (!db || !config) throw new Error("Daily reminders unavailable");
  const result = await deliverReminders(db, config);
  await scheduleBackup(db);
  if (result.failed) console.error("Practice notifications failed", result.failed);
}, {
  retry: (_, metadata) => metadata.deliveryCount > 4 ? { acknowledge: true } : { afterSeconds: 15 },
});

export async function POST(request: Request) {
  return handlePractice(request);
}
