import { isPhrase, type VocabularyItem as Item } from "./course";
import { normalizeEnglish, normalizeTranslit } from "./check";
import { seededShuffle } from "./shuffle";
import type { Exercise } from "./types";

const meanings = (it: Item) => new Set([it.en, ...(it.alt_en ?? [])].map(normalizeEnglish));

/** Up to `n` distractors for `target`: same kind (word/phrase) first, never sharing a meaning. */
export function distractorsFrom(vocabulary: Item[], target: Item, n: number, seed: string): string[] {
  const own = meanings(target);
  const candidates = vocabulary.filter((it) => it.id !== target.id);
  const sameKind = candidates.filter((it) => isPhrase(it) === isPhrase(target));
  const rest = candidates.filter((it) => isPhrase(it) !== isPhrase(target));
  const usedForms = new Set([normalizeTranslit(target.translit)]);
  const ids: string[] = [];
  for (const candidate of [...seededShuffle(sameKind, seed), ...seededShuffle(rest, seed)]) {
    if (ids.length >= n) break;
    const forms = meanings(candidate);
    const translit = normalizeTranslit(candidate.translit);
    if (usedForms.has(translit) || [...forms].some((meaning) => own.has(meaning))) continue;
    ids.push(candidate.id);
    usedForms.add(translit);
    for (const meaning of forms) own.add(meaning);
  }
  return ids;
}

/**
 * A review session from due item ids: alternates typing the Finglish and
 * picking the meaning, ~`size` exercises. Items are cycled if fewer are due.
 */
export function reviewFrom(vocabulary: Item[], dueIds: string[], size = 10, seed = "review"): Exercise[] {
  const byId = new Map(vocabulary.map((item) => [item.id, item]));
  const items = dueIds.map((id) => byId.get(id)).filter((x): x is Item => Boolean(x));
  if (items.length === 0) return [];
  const count = Math.min(size, Math.max(items.length, Math.min(size, items.length * 2)));
  return Array.from({ length: count }, (_, i) => {
    const k = i % items.length;
    const it = items[k];
    // Flip the type each time an item comes round again, so repeats test the other direction.
    const typed = (k + Math.floor(i / items.length)) % 2 === 0;
    const id = `review-${i + 1}-${it.id}`;
    return typed
      ? { id, type: "type_translit", direction: "en_to_fa", itemId: it.id }
      : { id, type: "multiple_choice", direction: "fa_to_en", itemId: it.id, distractorIds: distractorsFrom(vocabulary, it, 3, `${seed}:${id}`) };
  });
}
