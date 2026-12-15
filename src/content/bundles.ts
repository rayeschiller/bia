import type { ContentBundle } from "../lib/types";
import greetings from "./greetings.json";
import everydayFarsi from "./everyday-farsi.json";
import { conversationCourse } from "./conversation-course";

/** Path order is also the order in which prerequisites unlock. */
export const bundles: ContentBundle[] = [
  greetings as ContentBundle,
  everydayFarsi as ContentBundle,
  conversationCourse,
];
