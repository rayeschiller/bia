import { expect, it } from "vitest";
import { bundles } from "@/content/bundles";
import { normalizeEnglish, normalizeTranslit } from "./check";
import { requireItem } from "./content";
import { buildReviewExercises } from "./review";
import type { ContentBundle, Exercise, Phrase, Word } from "./types";

type Item = Word | Phrase;
const types = ["multiple_choice", "listen_choose", "match_pairs", "build_sentence", "type_translit"];
const itemKeys = new Set(["id", "fa", "translit", "en", "alt_en", "register", "formal", "note", "needsNativeCheck"]);
const english = (value: string) => normalizeEnglish(value.normalize("NFKC"));
const persian = (value: string) =>
  value.normalize("NFKC").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\p{M}\p{P}\sـ\u200c\u200d]/gu, "");
const finglish = (value: string) => normalizeTranslit(value.normalize("NFKC")).replace(/ /g, "");
const meanings = (item: Item) => new Set([item.en, ...(item.alt_en ?? [])].map(english));
const hasWords = (item: Item): item is Phrase => "wordIds" in item;

function validateContent(activeBundles: readonly ContentBundle[]): string[] {
  const errors: string[] = [];
  const fail = (id: string, message: string) => errors.push(`${id}: ${message}`);
  const ids = new Set<string>();
  const register = (id: string, kind: string) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fail(id, `invalid ${kind} ID`);
    if (ids.has(id)) fail(id, `duplicate ID (${kind})`);
    ids.add(id);
  };

  const words = new Map<string, Word>();
  const items = new Map<string, Item>();
  const units = activeBundles.flatMap((bundle) => bundle.units);
  for (const bundle of activeBundles) {
    for (const word of bundle.words) words.set(word.id, word);
    for (const item of [...bundle.words, ...bundle.phrases]) {
      register(item.id, "item");
      items.set(item.id, item);
      for (const key of Object.keys(item)) {
        if (!itemKeys.has(key) && (key !== "wordIds" || !hasWords(item))) fail(item.id, `unexpected field ${key}`);
      }
      for (const value of [item.en, ...(item.alt_en ?? [])]) {
        if (!value || !english(value)) fail(item.id, "empty English meaning");
      }
      if (!["formal", "colloquial", "both"].includes(item.register)) fail(item.id, "invalid register");
      for (const form of [item, ...(item.formal ? [item.formal] : [])]) {
        if (!form.fa || !/\p{Script=Arabic}/u.test(persian(form.fa)) || /[يكى]/.test(form.fa)) {
          fail(item.id, `invalid Persian text "${form.fa}"`);
        }
        if (!form.translit || !/^[a-zâ' -]+$/.test(form.translit) || !finglish(form.translit)
          || form.translit.trim() !== form.translit || form.translit.includes("  ")) {
          fail(item.id, `invalid Finglish "${form.translit}"`);
        }
      }
      if (item.formal?.fa === item.fa) fail(item.id, "formal Persian repeats the main form");
    }
  }

  // Imported JSON still needs to pass the field checks before label normalization.
  if (errors.length) return errors;

  const unchecked = new Set<string>();
  const stripSentencePunctuation = (value: string) =>
    value.normalize("NFC").replace(/[\p{P}\p{M}]/gu, "").trim().replace(/\s+/g, " ");
  for (const item of items.values()) {
    if (item.needsNativeCheck) unchecked.add(item.id);
    if (!hasWords(item)) continue;
    if (!item.wordIds.length) fail(item.id, "empty sentence tile list");
    const tiles = item.wordIds.map((wordId, index) => {
      const word = words.get(wordId);
      if (!word) fail(item.id, `sentence tile index ${index} references missing word ${wordId}`);
      if (word?.needsNativeCheck) unchecked.add(item.id);
      return word;
    });
    if (tiles.every((tile) => tile !== undefined)) {
      const reconstructed = tiles.map((tile) => tile.fa).join(" ");
      if (stripSentencePunctuation(reconstructed) !== stripSentencePunctuation(item.fa)) {
        fail(item.id, `tiles reconstruct "${reconstructed}" instead of "${item.fa}"`);
      }
      const reconstructedFinglish = tiles.map((tile) => tile.translit).join(" ");
      if (finglish(reconstructedFinglish) !== finglish(item.translit)) {
        fail(item.id, `tiles reconstruct "${reconstructedFinglish}" instead of "${item.translit}"`);
      }
    }
  }

  const activeItem = (location: string, id: string) => {
    const item = items.get(id);
    if (!item) fail(location, `unknown item ${id}`);
    if (unchecked.has(id)) fail(location, `${id} needs native review`);
    return item;
  };

  function distinct(
    location: string,
    options: Item[],
    fields: [string, (item: Item) => string][],
    allowRepeatTile = false,
  ) {
    for (const [label, key] of fields) {
      const seen = new Map<string, Item>();
      for (const option of options) {
        const value = key(option);
        const prior = seen.get(value);
        if (!value) fail(location, `${option.id} has a blank ${label} label`);
        if (prior && (!allowRepeatTile || prior.id !== option.id)) {
          fail(location, `${prior.id} and ${option.id} have the same ${label} label`);
        }
        seen.set(value, option);
      }
    }
  }

  const englishField: [string, (item: Item) => string] = ["English", (item) => english(item.en)];
  const persianFields: [string, (item: Item) => string][] = [
    ["Persian script", (item) => persian(item.fa)],
    ["Finglish", (item) => finglish(item.translit)],
  ];

  const introduced = new Set<string>();
  for (const unit of units) {
    register(unit.id, "unit");
    if (!unit.lessons.length) fail(unit.id, "no lessons");
    const unitTypes = new Set<Exercise["type"]>();
    for (const lesson of unit.lessons) {
      register(lesson.id, "lesson");
      const newItems = new Set(lesson.newItemIds);
      if (newItems.size < 5 || newItems.size > 8) fail(lesson.id, "expected 5–8 new items");
      if (newItems.size !== lesson.newItemIds.length) fail(lesson.id, "duplicate new item ID");
      for (const id of newItems) activeItem(lesson.id, id);
      const seen = new Set<string>();
      const lessonTypes = new Set<Exercise["type"]>();
      if (lesson.exercises.length < 10 || lesson.exercises.length > 12) {
        fail(lesson.id, `expected 10–12 exercises, found ${lesson.exercises.length}`);
      }
      for (const exercise of lesson.exercises) {
        const { id, type, direction, itemId, pairIds = [], distractorIds = [] } = exercise;
        register(id, "exercise");
        if (!types.includes(type)) fail(id, `invalid exercise type ${type}`);
        if (direction && !["fa_to_en", "en_to_fa"].includes(direction)) fail(id, `invalid direction ${direction}`);
        lessonTypes.add(type);
        unitTypes.add(type);
        const known = (itemId: string) => seen.has(itemId) || introduced.has(itemId);
        const pairs = pairIds.map((pairId) => activeItem(id, pairId)).filter((item) => item !== undefined);
        const target = itemId ? activeItem(id, itemId) : undefined;
        const distractors = distractorIds.map((distractorId) => activeItem(id, distractorId))
          .filter((item) => item !== undefined);
        if (new Set(distractorIds).size !== distractorIds.length) fail(id, "duplicate distractor ID");
        if (itemId && distractorIds.includes(itemId)) fail(id, "target is its own distractor");

        if (type === "match_pairs") {
          if (itemId || distractorIds.length) fail(id, "match_pairs only uses pair IDs");
          if (pairIds.length < 4 || pairIds.length > 5) fail(id, "expected 4–5 pair IDs");
          if (new Set(pairIds).size !== pairIds.length) fail(id, "duplicate pair ID");
          for (const pairId of pairIds) {
            if (!words.has(pairId)) fail(id, `pair ${pairId} is not a word`);
            if (!known(pairId)) fail(id, `pair ${pairId} appears before its introduction`);
          }
          distinct(id, pairs, [englishField, ...persianFields]);
          const pairMeanings = new Map<string, string>();
          for (const pair of pairs) {
            for (const meaning of meanings(pair)) {
              const other = pairMeanings.get(meaning);
              if (other && other !== pair.id) fail(id, `${other} and ${pair.id} share the meaning "${meaning}"`);
              pairMeanings.set(meaning, pair.id);
            }
          }
        } else {
          if (!itemId) fail(id, "missing target item ID");
          if (pairIds.length) fail(id, "pair IDs require match_pairs");
          if (itemId && type !== "multiple_choice" && !known(itemId)) {
            fail(id, `${itemId} appears before its introduction`);
          }
        }

        if (type === "multiple_choice" || type === "listen_choose") {
          if (distractorIds.length < 2 || distractorIds.length > 3) fail(id, "expected 2–3 distractors");
          if (target) {
            const choiceFields = type === "multiple_choice" && direction !== "en_to_fa" ? [englishField] : persianFields;
            distinct(id, [target, ...distractors], choiceFields);
            const targetMeanings = meanings(target);
            for (const distractor of distractors) {
              if ([...meanings(distractor)].some((value) => targetMeanings.has(value))) {
                fail(id, `distractor ${distractor.id} shares a meaning with ${target.id}`);
              }
            }
          }
        }

        if (type === "build_sentence") {
          if (distractorIds.length < 1 || distractorIds.length > 3) fail(id, "expected 1–3 tile distractors");
          for (const distractorId of distractorIds) {
            if (!words.has(distractorId)) fail(id, `tile distractor ${distractorId} is not a word`);
          }
          if (!target || !hasWords(target)) {
            fail(id, "build_sentence target must be a phrase");
          } else {
            const tiles = target.wordIds.map((wordId) => activeItem(id, wordId))
              .filter((item) => item !== undefined);
            for (const distractorId of distractorIds) {
              if (target.wordIds.includes(distractorId)) fail(id, `tile distractor ${distractorId} appears in the answer`);
            }
            distinct(id, [...tiles, ...distractors], persianFields, true);
          }
        }

        if (type === "type_translit" && distractorIds.length) fail(id, "type_translit does not use distractors");
        if (itemId) seen.add(itemId);
        for (const pairId of pairIds) seen.add(pairId);
      }
      if (lessonTypes.size < 4) fail(lesson.id, `expected at least four exercise types, found ${lessonTypes.size}`);
      for (const id of seen) {
        if (!introduced.has(id) && !newItems.has(id)) fail(lesson.id, `first use of ${id} missing from newItemIds`);
      }
      for (const id of newItems) {
        if (introduced.has(id) || !seen.has(id)) fail(lesson.id, `${id} is not first tested here`);
      }
      for (const id of seen) introduced.add(id);
    }
    if (unitTypes.size !== types.length) fail(unit.id, `expected all five exercise types, found ${unitTypes.size}`);
  }
  return errors;
}

it("validates the active curriculum as one ordered course", () => {
  const errors = validateContent(bundles);
  expect(errors, errors.join("\n")).toEqual([]);
});

it("excludes unchecked items from review and generates distinct English choices", () => {
  const items = bundles.flatMap((bundle) => [...bundle.words, ...bundle.phrases]);
  const flaggedWords = new Set(bundles.flatMap((bundle) => bundle.words)
    .filter((word) => word.needsNativeCheck)
    .map((word) => word.id));
  const unchecked = new Set(items.filter((item) => item.needsNativeCheck
    || (hasWords(item) && item.wordIds.some((id) => flaggedWords.has(id))))
    .map((item) => item.id));
  expect(buildReviewExercises([...unchecked], unchecked.size * 2)).toEqual([]);

  for (const item of items) {
    if (unchecked.has(item.id)) continue;
    const review = buildReviewExercises([item.id], 2, "content-validation");
    expect(review.map((exercise) => exercise.type), item.id).toEqual(["type_translit", "multiple_choice"]);
    const choices = review[1].distractorIds ?? [];
    expect(choices.length, item.id).toBeGreaterThanOrEqual(2);
    expect(choices.filter((id) => unchecked.has(id)), item.id).toEqual([]);
    const labels = [item, ...choices.map(requireItem)].map((choice) => english(choice.en));
    expect(new Set(labels).size, item.id).toBe(labels.length);
  }
});
