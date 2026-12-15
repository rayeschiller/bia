import { expect, it } from "vitest";
import { getUnits } from "@/lib/content";
import { isFreeLesson, path, reviewVocabulary, vocabularyFor } from "./course";
import { reviewFrom } from "@/lib/review-core";

it("publishes only an outline and keeps exactly the first five units free", () => {
  expect(path).toHaveLength(13);
  expect(path.flatMap((unit) => unit.lessons).filter((lesson) => isFreeLesson(lesson.id))).toHaveLength(11);
  for (const [index, unit] of path.entries()) {
    for (const lesson of unit.lessons) {
      expect(Object.keys(lesson).sort()).toEqual(["id", "title"]);
      expect(isFreeLesson(lesson.id)).toBe(index < 5);
    }
  }
  expect(isFreeLesson("unknown")).toBe(false);
});

it("provides each lesson with all of its choices and tiles", () => {
  for (const lesson of getUnits().flatMap((unit) => unit.lessons)) {
    const items = vocabularyFor([lesson]);
    const ids = new Set(items.map((item) => item.id));
    for (const item of items) {
      if ("wordIds" in item) expect(item.wordIds.every((id) => ids.has(id))).toBe(true);
    }
    for (const ex of lesson.exercises) {
      const all = [ex.itemId, ...(ex.pairIds ?? []), ...(ex.distractorIds ?? [])];
      for (const id of all) if (id) expect(ids.has(id)).toBe(true);
    }
  }
});

it("filters paid review items even if local progress lists them as due", () => {
  const paid = "where-is-the-pharmacy";
  expect(reviewFrom(reviewVocabulary(false), [paid])).toEqual([]);
  expect(reviewFrom(reviewVocabulary(true), [paid])).toHaveLength(2);
  expect(reviewVocabulary(true).some((item) => item.exact)).toBe(true);
  expect(reviewFrom(reviewVocabulary(false), ["salam"])).toHaveLength(2);
});
