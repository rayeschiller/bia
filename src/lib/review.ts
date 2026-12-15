/** Whole-course helpers for content validation. Browsers only get their own vocabulary. */
import { getAllItems, isScorableItem, type Item } from "./content";
import { distractorsFrom, reviewFrom } from "./review-core";

const items = getAllItems().filter((item) => isScorableItem(item.id));

export const pickDistractors = (target: Item, n: number, seed: string) => distractorsFrom(items, target, n, seed);
export const buildReviewExercises = (due: string[], size?: number, seed?: string) => reviewFrom(items, due, size, seed);
