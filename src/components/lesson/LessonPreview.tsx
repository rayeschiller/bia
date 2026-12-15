import { Button } from "@/components/ui/Button";
import { InstagramNotice } from "@/components/account/InstagramNotice";
import { FaText } from "@/components/ui/FaText";
import { SpeakerButton } from "@/components/ui/SpeakerButton";
import { useVocabulary } from "./Vocabulary";
import type { Lesson } from "@/lib/types";
import { LessonShell } from "./LessonShell";

export function LessonPreview({ lesson, tip, audioRate, onStart }: {
  lesson: Lesson;
  tip?: string;
  audioRate: number;
  onStart: () => void;
}) {
  const requireItem = useVocabulary();
  return (
    <LessonShell progress={0} footer={<Button onClick={onStart}>Start practice</Button>}>
      <h1 className="text-2xl font-black">{lesson.title}</h1>
      <InstagramNotice />
      <p className="mt-2 font-semibold text-ink-muted">{tip ?? "Meet the words you’ll use. Tap a speaker to hear how each one sounds."}</p>
      <ul className="mt-5 divide-y-2 divide-border rounded-card border-2 border-border bg-surface px-3">
        {lesson.newItemIds.map((id) => {
          const item = requireItem(id);
          return (
            <li key={id} className="flex items-center gap-3 py-2">
              <SpeakerButton text={item.fa} rate={audioRate} label={`Hear ${item.translit}`} />
              <div className="min-w-0">
                <FaText fa={item.fa} translit={item.translit} className="items-start" />
                <p className="text-sm font-semibold text-ink-muted">{item.en}</p>
                {(item.note || item.formal || item.register === "formal") && (
                  <details className="mt-1 text-sm text-ink-muted">
                    <summary className="cursor-pointer font-bold">Usage</summary>
                    {item.note && <p className="mt-1">{item.note}</p>}
                    {item.register === "formal" && <p>Formal use</p>}
                    {item.formal && <div className="mt-1 flex flex-wrap items-center gap-2">Formal alternative <FaText {...item.formal} size="sm" /></div>}
                  </details>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </LessonShell>
  );
}
