import { createHash } from "node:crypto";

// A local cache namespace and stale-tab guard. Authentication still comes from the cookie.
export function progressScope(sub: string) {
  return createHash("sha256").update("bia:progress:" + sub).digest("hex");
}
