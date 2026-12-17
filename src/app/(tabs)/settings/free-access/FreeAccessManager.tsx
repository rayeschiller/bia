"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { changeAccess } from "./actions";

export function FreeAccessManager({ emails }: { emails: string[] }) {
  const [result, submit, pending] = useActionState(changeAccess, null);
  const [removing, setRemoving] = useState<string | null>(null);

  return (
    <>
      <Card>
        <form action={submit} onSubmit={() => setRemoving(null)} className="flex flex-col gap-3">
          <label htmlFor="grant-email" className="font-extrabold">Google account email</label>
          <input id="grant-email" type="email" name="email" required maxLength={254} placeholder="friend@example.com"
            autoComplete="off" autoCapitalize="none" spellCheck={false} readOnly={pending}
            className="min-h-12 w-full rounded-2xl border-2 border-border bg-bg px-3 text-base focus:border-primary" />
          <input type="hidden" name="action" value="add" />
          <Button type="submit" disabled={pending}>Give free access</Button>
          <p className="text-sm text-ink-muted">Bia won’t send an email. Ask them to sign in at learnwithbia.com with this Google account.</p>
        </form>
        <p role="status" className={`mt-3 text-sm font-bold break-all empty:hidden ${result?.ok ? "text-success-ink" : "text-error-ink"}`}>
          {pending ? "Saving…" : result?.message}
        </p>
      </Card>
      <h2 className="mb-2 mt-6 text-lg font-black">Free access ({emails.length})</h2>
      {emails.length === 0 ? (
        <p className="text-sm text-ink-muted">No one else has free access yet.</p>
      ) : (
        <Card className="divide-y divide-border py-1">
          {emails.map(email => (
            <div className="py-2" key={email}>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-sm font-bold break-all">{email}</span>
                {removing !== email && (
                  <button type="button" disabled={pending} className="min-h-12 font-bold text-error-ink"
                    aria-label={`Remove free access for ${email}`} onClick={() => setRemoving(email)}>Remove</button>
                )}
              </div>
              {removing === email && (
                <form action={submit} onSubmit={() => setRemoving(null)} className="flex flex-col gap-2 pb-2 pt-1">
                  <input type="hidden" name="action" value="remove" />
                  <input type="hidden" name="email" value={email} />
                  <p className="text-sm">Remove free access? They’ll keep their progress and any paid access.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" disabled={pending} onClick={() => setRemoving(null)}>Cancel</Button>
                    <Button type="submit" variant="error" disabled={pending}>Remove</Button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
