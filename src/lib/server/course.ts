import { exactVerbFormIds } from "@/content/conversation-course";
import { getUnits, isScorableItem, requireItem } from "@/lib/content";
import { FREE_UNITS, isPhrase, type PathUnit, type VocabularyItem } from "@/lib/course";
import type { Lesson } from "@/lib/types";

const units = getUnits();
export const path: PathUnit[] = units.map(({ id, title, emoji, lessons }) => ({
  id, title, emoji, lessons: lessons.map(({ id, title }) => ({ id, title })),
}));

const freeLessons = units.slice(0, FREE_UNITS).flatMap((unit) => unit.lessons);
const freeIds = new Set(freeLessons.map((lesson) => lesson.id));
export const isFreeLesson = (lessonId: string) => freeIds.has(lessonId);

/** Include all referenced tiles and choices, never the rest of the source bundle. */
export function vocabularyFor(lessons: Lesson[]): VocabularyItem[] {
  const ids = new Set<string>();
  for (const lesson of lessons) {
    for (const id of lesson.newItemIds) ids.add(id);
    for (const exercise of lesson.exercises) {
      if (exercise.itemId) ids.add(exercise.itemId);
      for (const id of exercise.pairIds ?? []) ids.add(id);
      for (const id of exercise.distractorIds ?? []) ids.add(id);
    }
  }
  for (const id of ids) {
    const item = requireItem(id);
    if (isPhrase(item)) for (const word of item.wordIds) ids.add(word);
  }
  return Array.from(ids, (id) => exactVerbFormIds.has(id) ? { ...requireItem(id), exact: true } : requireItem(id));
}

const reviewItems = (lessons: Lesson[]) => vocabularyFor(lessons).filter((item) => isScorableItem(item.id));
const free = reviewItems(freeLessons);
const full = reviewItems(units.flatMap((unit) => unit.lessons));
export const reviewVocabulary = (paid: boolean) => paid ? full : free;
