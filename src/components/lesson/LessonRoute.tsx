"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { PathUnit } from "@/lib/course";
import type { Lesson } from "@/lib/types";
import { firstIncompleteUnit, newItemExerciseIds, unitState } from "@/lib/lesson";
import { useProgress } from "@/lib/progress";
import { LessonPreview } from "./LessonPreview";
import { LessonPlayer } from "./LessonPlayer";

/** The server authorizes the lesson. Progress controls sequencing only. */
export function LessonRoute({ lesson, units, tip }: { lesson: Lesson; units: PathUnit[]; tip?: string }) {
  const lessonId = lesson.id;
  const { progress, completeLesson } = useProgress();
  const [startedLesson, setStartedLesson] = useState<string | null>(null);
  const newIds = useMemo(() => newItemExerciseIds(lesson), [lesson]);
  const unit = units.find((u) => u.lessons.some((l) => l.id === lessonId))!;
  const completed = new Set(progress.completedLessons);
  const current = units[firstIncompleteUnit(units, completed)];

  if (unitState(unit, completed, current === unit) === "locked") {
    return (
      <main className="mx-auto w-full max-w-lg px-4 py-12">
        <h1 className="text-2xl font-black">{unit.title} is locked</h1>
        <p className="mt-2 text-ink-muted">Finish the earlier units on your path to unlock this one.</p>
        <Link href="/" className="mt-6 inline-block font-extrabold text-primary underline">
          Back to Learn
        </Link>
      </main>
    );
  }

  if (startedLesson !== lessonId) {
    return <LessonPreview lesson={lesson} tip={tip} audioRate={progress.settings.audioRate} onStart={() => setStartedLesson(lessonId)} />;
  }

  return (
    <LessonPlayer
      key={lessonId}
      title={lesson.title}
      exercises={lesson.exercises}
      newExerciseIds={newIds}
      onComplete={(xp) => completeLesson(lesson.id, xp)}
    />
  );
}
