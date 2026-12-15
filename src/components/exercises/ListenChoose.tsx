"use client";

import { useEffect, useState } from "react";
import { FaText } from "@/components/ui/FaText";
import { SpeakerButton } from "@/components/ui/SpeakerButton";
import { speak } from "@/lib/audio";
import { AnswerReveal } from "./AnswerReveal";
import { ExerciseHeader } from "./ExerciseHeader";
import { OptionCard } from "./OptionCard";
import type { ExerciseProps } from "./types";
import { useChoice } from "./useChoice";

/** Hear the word (auto-plays once), pick the Persian card. A text clue keeps the same question playable without audio. */
export function ListenChoose({ exercise, showTranslit, isNew, seed, audioRate = 1, onReadyChange, onAnswer, ref }: ExerciseProps) {
  const [readInstead, setReadInstead] = useState(false);
  const { target, options, pick, checked, stateOf } = useChoice({
    exercise,
    seed,
    ref,
    onReadyChange,
    onAnswer,
    reveal: (t) => <AnswerReveal items={[t]} />,
  });

  useEffect(() => {
    speak(target.fa, { rate: audioRate });
    // Auto-play once per exercise attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  return (
    <div className="flex flex-1 flex-col gap-6">
      <ExerciseHeader title={readInstead ? "Pick the Persian" : "What do you hear?"} isNew={isNew} />

      {readInstead ? (
        <p className="rounded-card border-2 border-border bg-surface px-4 py-5 text-center text-2xl font-bold">{target.en}</p>
      ) : (
        <>
          <div className="flex items-center justify-center gap-4 py-2">
            <SpeakerButton text={target.fa} rate={audioRate} size="lg" label="Play the word" />
            <SpeakerButton text={target.fa} speed="slow" label="Play the word slowly" />
          </div>
          <button
            type="button"
            className="min-h-12 self-center font-bold text-primary underline"
            onClick={() => setReadInstead(true)}
            disabled={checked}
          >
            Use a text clue instead
          </button>
        </>
      )}

      <div role="group" aria-label="Answer options" className="grid grid-cols-2 gap-3">
        {options.map((o) => (
          <OptionCard
            key={o.id}
            state={stateOf(o.id)}
            onClick={checked ? undefined : () => pick(o.id)}
            className="min-h-20"
          >
            <FaText fa={o.fa} translit={o.translit} showTranslit={showTranslit(o.id)} size="md" />
          </OptionCard>
        ))}
      </div>
    </div>
  );
}
