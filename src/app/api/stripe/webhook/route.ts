import { InvalidCourseEvent, billingConfig, recordStripeEvent, stripeClient } from "@/lib/server/billing";
import { getKV } from "@/lib/server/progressStore";

export async function POST(req: Request) {
  const config = billingConfig();
  const db = getKV();
  if (!config || !db) return new Response("Unavailable", { status: 503 });
  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });
  let event;
  try {
    event = stripeClient(config.key).webhooks.constructEvent(await req.text(), signature, config.signingSecret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  try {
    await recordStripeEvent(db, event);
    return Response.json({ received: true });
  } catch (err) {
    if (err instanceof InvalidCourseEvent) {
      console.error("Bia payment validation failed", event.id, event.type);
      return new Response("Payment requires review", { status: 503 });
    }
    // Stripe retries on non-2xx. Do not log the event, which includes customer details.
    console.error("Bia payment update failed", event.id, event.type);
    return new Response("Temporary storage failure", { status: 503 });
  }
}
