"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { googleEmail, grantKey, isOwnerEmail, ownerStatus } from "@/lib/server/access";
import { getKV } from "@/lib/server/progressStore";

export type AccessResult = { ok: boolean; message: string };

export async function changeAccess(_previous: AccessResult | null, form: FormData): Promise<AccessResult> {
  const origin = (await headers()).get("origin");
  if (!origin || origin !== process.env.BIA_SITE_URL || await ownerStatus() !== "owner") {
    return { ok: false, message: "Sign in as the course owner to manage access." };
  }

  const email = googleEmail(form.get("email"));
  const action = form.get("action");
  if (!email || (action !== "add" && action !== "remove")) {
    return { ok: false, message: "Enter one valid Google account email." };
  }
  if (isOwnerEmail(email)) return { ok: false, message: "You already have full access as the owner." };

  const db = getKV();
  const unavailable = { ok: false, message: "Couldn’t save this change. Refresh and try again." };
  if (!db) return unavailable;
  let changed: number;
  try {
    changed = action === "add"
      ? await db.hsetnx(grantKey(), email, "unclaimed")
      : await db.hdel(grantKey(), email);
  } catch {
    return unavailable;
  }
  refresh();
  const message = action === "add"
    ? changed ? `Free access added for ${email}.` : `${email} already has free access.`
    : changed ? `Free access removed for ${email}.` : `${email} is no longer on the list.`;
  return { ok: true, message };
}
