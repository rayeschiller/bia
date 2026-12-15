"use client";

import Link from "next/link";
import { COURSE_PRICE, FREE_UNITS, type PathUnit } from "@/lib/course";
import { InstagramNotice } from "@/components/account/InstagramNotice";
import { firstIncompleteUnit } from "@/lib/lesson";
import { useProgress } from "@/lib/progress";
import { currentStreak, todayLocal } from "@/lib/progress/core";
import { ReviewButton } from "./ReviewButton";
import { SkillPath } from "./SkillPath";
import { TopBar } from "./TopBar";

/** Home: stats bar, current-unit banner, the skill path, and the review button. */
export function HomeView({ units, paid, testMode, reviewIds }: { units: PathUnit[]; paid: boolean; testMode: boolean; reviewIds: string[] }) {
  const { progress, dueReviewItemIds } = useProgress();
  const done = new Set(progress.completedLessons);
  const firstIncomplete = firstIncompleteUnit(units, done);
  const currentIndex = firstIncomplete === -1 ? units.length - 1 : firstIncomplete;
  const current = units[currentIndex];
  const nextLesson = current.lessons.find((l) => !done.has(l.id));
  const needsPass = !paid && currentIndex >= FREE_UNITS;

  return (
    <>
      <TopBar streak={currentStreak(progress, todayLocal())} xp={progress.xp} />
      <main className="px-4">
        <InstagramNotice />
        <section className="learn-unit-banner mt-4 rounded-card bg-primary px-4 py-3 text-on-primary dark:bg-[#1646a0] dark:text-white">
          <p className="text-xs font-extrabold tracking-wider uppercase opacity-80">Unit {currentIndex + 1}</p>
          <h1 className="text-xl font-black">{current.title}</h1>
          <p className="text-sm font-bold opacity-90">
            {needsPass ? "You finished the free units!" : nextLesson ? `Next: ${nextLesson.title}` : "Course complete!"}
          </p>
        </section>
        {needsPass ? (
          <Link href="/unlock" className="mt-3 flex min-h-12 items-center justify-center rounded-2xl border-b-4 border-accent-shadow bg-accent px-3 font-extrabold text-on-accent">
            {testMode ? "Try test checkout · No charge" : `Unlock Units 6–13 · ${COURSE_PRICE} once + tax`}
          </Link>
        ) : !paid && (
          <p className="mt-3 text-center text-sm font-bold text-ink-muted">
            First {FREE_UNITS} units free · <Link className="text-primary underline" href="/unlock">{testMode ? "Test checkout · No charge" : `Full course ${COURSE_PRICE} + tax`}</Link>
          </p>
        )}

        <SkillPath units={units} paid={paid} completedLessons={progress.completedLessons} />

        <ReviewButton dueCount={dueReviewItemIds(new Set(reviewIds), Infinity).length} />
      </main>
    </>
  );
}
