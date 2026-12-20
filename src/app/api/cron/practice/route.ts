import { getKV } from "@/lib/server/progressStore";
import { deliverReminders, pushConfig } from "@/lib/server/reminders";

export const maxDuration = 90;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const db = getKV();
  const config = pushConfig();
  if (!db || !config) return new Response("Push unavailable", { status: 503 });
  try {
    const counts = await deliverReminders(db, config);
    if (counts.sent || counts.expired) console.info("Practice delivery", counts);
    if (counts.failed) console.error("Practice notifications failed", counts.failed);
    return Response.json(counts, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Practice scheduler failed");
    return new Response("Could not load reminders", { status: 503 });
  }
}
