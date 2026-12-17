import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { grantKey, ownerStatus } from "@/lib/server/access";
import { getKV } from "@/lib/server/progressStore";
import { FreeAccessManager } from "./FreeAccessManager";

export const metadata: Metadata = { title: "Free access · Bia", robots: { index: false } };

export default async function FreeAccessPage() {
  await connection();
  if (await ownerStatus() !== "owner") notFound();
  const db = getKV();
  const emails = db ? await db.hkeys(grantKey()).catch(() => null) : null;
  return (
    <main className="px-4 pt-3">
      <Link href="/settings" className="inline-flex min-h-12 items-center font-extrabold text-primary">← Settings</Link>
      <h1 className="text-2xl font-black">Give free access</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">Your owner account already has the full course. Add someone else’s Google email to give them all lessons for free.</p>
      {emails ? <FreeAccessManager emails={emails.sort()} /> : (
        <p role="alert">Couldn’t load the access list. Refresh this page to try again.</p>
      )}
    </main>
  );
}
