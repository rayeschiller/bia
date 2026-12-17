import { currentAccount } from "@/auth";
import { freeAccess } from "@/lib/server/access";
import { billingConfig, checkout, stripeClient } from "@/lib/server/billing";
import { getKV } from "@/lib/server/progressStore";

export async function POST(req: Request) {
  const config = billingConfig();
  const db = getKV();
  if (!config || !db) return new Response("Checkout unavailable", { status: 503 });
  if (req.headers.get("origin") !== config.origin) return new Response("Invalid origin", { status: 403 });
  const account = await currentAccount();
  if (!account) return new Response("Sign in to continue", { status: 401 });
  try {
    // A grant may have been added since the learner opened the purchase page.
    const result = await freeAccess(db, account)
      ? { url: "/unlock" }
      : await checkout(db, stripeClient(config.key), account.sub, config.origin, config.priceId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Bia checkout creation failed");
    return new Response("Could not open checkout", { status: 502 });
  }
}
