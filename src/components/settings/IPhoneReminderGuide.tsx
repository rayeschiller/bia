import Image from "next/image";

interface GuideProps {
  expanded: boolean;
  preview: boolean;
  saved: boolean;
}

export function IPhoneReminderGuide({ expanded, preview, saved }: GuideProps) {
  const steps = [
    <>
      <span className="font-extrabold">Tap Share</span>{" "}
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" className="inline size-5 align-text-bottom text-primary">
        <path d="M12 15V2m-4 4 4-4 4 4M8 10H5v11h14V10h-3" />
      </svg>
      <p className="mt-1"><strong>Chrome</strong> · Look to the right of the address bar.</p>
      <p className="mt-1"><strong>Safari</strong> · Look in the toolbar or tap the page menu (•••) first.</p>
    </>,
    <>
      Scroll down to <strong>Add to Home Screen</strong>. Turn on <strong>Open as Web App</strong> if shown,
      then tap <strong>Add</strong>.
    </>,
    <>
      Open <strong>Bia</strong> from your Home Screen. Go to <strong>Settings</strong>
      {preview ? "." : " and sign in with Google."}
    </>,
    <>
      Choose a time under <strong>Daily practice reminder</strong>. Tap{" "}
      <strong>{saved ? "Save on this device" : "Turn on notifications"}</strong>, then <strong>Allow</strong> if asked.
    </>,
  ];

  return (
    <details open={expanded} className="group rounded-tile bg-surface-2 px-3 text-sm">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-3 font-extrabold text-primary [&::-webkit-details-marker]:hidden">
        <Image src="/icon-192.png?v=2" unoptimized alt="" width={40} height={40} className="rounded-[10px]" />
        <span className="flex-1 text-base">Set up on iPhone or iPad</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0 group-open:rotate-180">
          <path d="m5 8 5 5 5-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      </summary>
      <ol className="space-y-3" role="list">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-2.5">
            <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-black text-on-primary">
              {i + 1}
            </span>
            <div className="pt-0.5">{step}</div>
          </li>
        ))}
      </ol>
      <p className="mt-3 border-t border-border py-3 text-ink-muted">
        To check delivery, tap <strong>Send test in 10 seconds</strong> and lock your phone.
      </p>
    </details>
  );
}
