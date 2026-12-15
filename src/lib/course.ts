import type { Lesson, Phrase, Unit, Word } from "./types";

export const FREE_UNITS = 5;
export const COURSE_CENTS = 999;
export const COURSE_PRICE = `$${(COURSE_CENTS / 100).toFixed(2)}`;
export const COURSE_ID = "bia-farsi-6-13";

/** Only these fields are public for units the learner hasn't purchased. */
export type PathUnit = Omit<Unit, "lessons"> & { lessons: Pick<Lesson, "id" | "title">[] };
export type VocabularyItem = (Word | Phrase) & { exact?: boolean };

export function isPhrase(item: VocabularyItem): item is Phrase {
  return "wordIds" in item;
}
