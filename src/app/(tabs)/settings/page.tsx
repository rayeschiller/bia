import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PracticeReminder } from "@/components/settings/PracticeReminder";
import { previewReminders, pushConfig } from "@/lib/server/reminders";
import { AccountCard } from "@/components/settings/AccountCard";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { ownerStatus } from "@/lib/server/access";

export const metadata: Metadata = { title: "Settings · Bia" };

export default async function SettingsPage() {
  await connection();
  const owner = await ownerStatus();
  return (
    <main className="px-4 pt-6">
      <h1 className="text-2xl font-black">Settings</h1>
      <div className="mt-5 empty:hidden">
        <AccountCard owner={owner} />
      </div>
      <Link href="/unlock" className="mt-3 flex min-h-12 items-center justify-between px-1 font-extrabold text-primary">
        Course access &amp; purchases <span aria-hidden>→</span>
      </Link>
      <PracticeReminder publicKey={pushConfig()?.publicKey ?? null} preview={previewReminders()} />
      <SettingsForm />
    </main>
  );
}
