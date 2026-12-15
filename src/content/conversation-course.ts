import type { ContentBundle, Exercise, Lesson, Phrase, Register, Unit, Word } from "@/lib/types";

type LessonNote = { tip: string; sourceNumbers: number[] };

const words: Word[] = [];
const phrases: Phrase[] = [];
export const lessonNotes: Record<string, LessonNote> = {};

function word(id: string, fa: string, translit: string, en: string, register: Register = "both") {
  words.push({ id, fa, translit, en, register });
}

// Preserve person, tense, and polarity when grading these forms in lessons or review.
export const exactVerbFormIds = new Set<string>();

function verb(id: string, fa: string, translit: string, en: string, register: Register = "both") {
  word(id, fa, translit, en, register);
  exactVerbFormIds.add(id);
}

function phrase(id: string, fa: string, translit: string, en: string, wordIds: string[], register: Register = "colloquial") {
  phrases.push({ id, fa, translit, en, wordIds, register });
  if (wordIds.some((wordId) => exactVerbFormIds.has(wordId))) exactVerbFormIds.add(id);
}

type ExerciseBody = Omit<Exercise, "id">;

function choice(itemId: string, ...distractorIds: string[]): ExerciseBody {
  return { type: "multiple_choice", direction: "fa_to_en", itemId, distractorIds };
}

function say(itemId: string, ...distractorIds: string[]): ExerciseBody {
  return { type: "multiple_choice", direction: "en_to_fa", itemId, distractorIds };
}

function match(...pairIds: string[]): ExerciseBody {
  return { type: "match_pairs", pairIds };
}

function build(itemId: string, ...distractorIds: string[]): ExerciseBody {
  return { type: "build_sentence", itemId, distractorIds };
}

function listen(itemId: string, ...distractorIds: string[]): ExerciseBody {
  return { type: "listen_choose", itemId, distractorIds };
}

function type(itemId: string): ExerciseBody {
  return { type: "type_translit", itemId };
}

function lesson(id: string, title: string, tip: string, sourceNumbers: number[], newItemIds: string[], exercises: ExerciseBody[]): Lesson {
  const result = {
    id, title, newItemIds,
    exercises: exercises.map((exercise, index) => ({ ...exercise, id: `${id}-ex-${index + 1}` })),
  };
  lessonNotes[id] = { tip, sourceNumbers };
  return result;
}

word("excuse-me", "ببخشید", "bebakhshid", "excuse me");
word("where-is-it", "کجاست", "kojâst", "where is it?");
word("bus-stop", "ایستگاه اتوبوس", "istgâh-e otobus", "bus stop");
word("pharmacy", "داروخانه", "dârukhâne", "pharmacy");
phrase("where-is-the-pharmacy", "داروخانه کجاست؟", "dârukhâne kojâst", "Where is the pharmacy?", ["pharmacy", "where-is-it"], "both");
phrase("excuse-me-where-is-the-bus-stop", "ببخشید، ایستگاه اتوبوس کجاست؟", "bebakhshid istgâh-e otobus kojâst", "Excuse me, where is the bus stop?", ["excuse-me", "bus-stop", "where-is-it"], "both");

const gettingAttention = lesson(
  "around-town-getting-attention", "Get someone’s attention",
  "Start with bebakhshid when you approach a stranger. To ask where a place is, say its name followed by kojâst.",
  [14, 62],
  ["excuse-me", "where-is-it", "bus-stop", "pharmacy", "where-is-the-pharmacy", "excuse-me-where-is-the-bus-stop"],
  [
    choice("excuse-me", "salam", "mamnun"),
    choice("where-is-it", "chetori", "esmet-chiye"),
    choice("bus-stop", "pharmacy", "food-tea"),
    choice("pharmacy", "bus-stop", "food-water"),
    match("excuse-me", "where-is-it", "bus-stop", "pharmacy"),
    choice("where-is-the-pharmacy", "excuse-me-where-is-the-bus-stop", "halet-chetore"),
    choice("excuse-me-where-is-the-bus-stop", "where-is-the-pharmacy", "esmet-chiye"),
    say("excuse-me", "mamnun", "lotfan"),
    listen("where-is-the-pharmacy", "excuse-me-where-is-the-bus-stop", "hal-e-shoma-chetore"),
    build("excuse-me-where-is-the-bus-stop", "pharmacy", "mamnun"),
    type("excuse-me"),
  ],
);

verb("can-you-polite", "می‌شه", "mishe", "is it possible…?", "colloquial");
verb("repeat-it-polite", "تکرار کنید", "tekrâr konid", "repeat it (polite)");
word("slower", "آروم‌تر", "ârumtar", "more slowly", "colloquial");
verb("speak-polite", "حرف بزنید", "harf bezanid", "speak (polite)");
phrase("could-you-repeat", "می‌شه تکرار کنید؟", "mishe tekrâr konid", "Could you repeat that?", ["can-you-polite", "repeat-it-polite"]);
phrase("could-you-speak-more-slowly", "می‌شه آروم‌تر حرف بزنید؟", "mishe ârumtar harf bezanid", "Could you speak more slowly?", ["can-you-polite", "slower", "speak-polite"]);

const makingRequests = lesson(
  "around-town-making-requests", "Make a polite request",
  "Mishe opens a request in everyday conversation. With a stranger, polite forms such as konid and bezanid are a good choice.",
  [15, 42, 62],
  ["can-you-polite", "repeat-it-polite", "slower", "speak-polite", "could-you-repeat", "could-you-speak-more-slowly"],
  [
    choice("can-you-polite", "where-is-it", "excuse-me"),
    choice("repeat-it-polite", "speak-polite", "mamnun"),
    choice("slower", "lotfan", "excuse-me"),
    choice("speak-polite", "repeat-it-polite", "where-is-it"),
    match("can-you-polite", "repeat-it-polite", "slower", "speak-polite"),
    choice("could-you-repeat", "could-you-speak-more-slowly", "where-is-the-pharmacy"),
    choice("could-you-speak-more-slowly", "could-you-repeat", "excuse-me-where-is-the-bus-stop"),
    say("could-you-repeat", "could-you-speak-more-slowly", "where-is-the-pharmacy"),
    listen("could-you-speak-more-slowly", "could-you-repeat", "excuse-me-where-is-the-bus-stop"),
    build("could-you-speak-more-slowly", "repeat-it-polite", "excuse-me"),
    say("mamnun", "excuse-me", "lotfan"),
  ],
);

verb("infinitive-to-go", "رفتن", "raftan", "to go");
verb("infinitive-to-come", "آمدن", "âmadan", "to come");
verb("infinitive-to-call", "زنگ زدن", "zang zadan", "to call");
verb("infinitive-to-speak", "حرف زدن", "harf zadan", "to speak");
word("to-home", "به خونه", "be khune", "home (as a destination)", "colloquial");
phrase("to-go-home", "رفتن به خونه", "raftan be khune", "To go home", ["infinitive-to-go", "to-home"]);
word("with-a-friend", "با یه دوست", "bâ ye dust", "with a friend", "colloquial");
phrase("to-speak-with-a-friend", "حرف زدن با یه دوست", "harf zadan bâ ye dust", "To talk with a friend", ["infinitive-to-speak", "with-a-friend"]);

const verbInfinitives = lesson(
  "everyday-verbs-verb-infinitives", "Meet the infinitive",
  "The infinitive is the form you look up in a dictionary. In zang zadan, the two words work together as one verb meaning “to call.”",
  [23, 25, 41],
  ["infinitive-to-go", "infinitive-to-come", "infinitive-to-call", "infinitive-to-speak", "to-home", "with-a-friend", "to-go-home", "to-speak-with-a-friend"],
  [
    choice("infinitive-to-go", "infinitive-to-come", "infinitive-to-call"),
    choice("infinitive-to-come", "infinitive-to-go", "infinitive-to-speak"),
    choice("infinitive-to-call", "infinitive-to-speak", "infinitive-to-come"),
    choice("infinitive-to-speak", "infinitive-to-call", "infinitive-to-go"),
    match("infinitive-to-go", "infinitive-to-come", "infinitive-to-call", "infinitive-to-speak"),
    choice("to-go-home", "to-speak-with-a-friend", "could-you-repeat"),
    choice("to-speak-with-a-friend", "to-go-home", "could-you-speak-more-slowly"),
    choice("to-home", "with-a-friend", "where-is-it"),
    choice("with-a-friend", "to-home", "where-is-it"),
    listen("infinitive-to-speak", "infinitive-to-call", "infinitive-to-go"),
    build("to-speak-with-a-friend", "infinitive-to-go", "infinitive-to-come"),
    type("infinitive-to-go"),
  ],
);

word("pronoun-they", "اونا", "unâ", "they", "colloquial");
word("pronoun-we", "ما", "mâ", "we");
verb("we-go", "می‌ریم", "mirim", "we go", "colloquial");
verb("they-are-going", "می‌رن", "miran", "they go", "colloquial");
word("also", "هم", "ham", "also");
phrase("we-go-too", "ما هم می‌ریم", "mâ ham mirim", "We’re going too.", ["pronoun-we", "also", "we-go"]);
phrase("they-go-too", "اونا هم می‌رن", "unâ ham miran", "They’re going too.", ["pronoun-they", "also", "they-are-going"]);

const whoDoesWhat = lesson(
  "everyday-verbs-who-does-what", "Say who’s doing it",
  "Mâ means “we” and unâ means “they.” The endings in mirim and miran tell you who’s going even if you leave the pronoun out. Ham means “too.”",
  [3, 27, 29],
  ["pronoun-they", "pronoun-we", "we-go", "they-are-going", "also", "we-go-too", "they-go-too"],
  [
    choice("pronoun-they", "pronoun-we", "numbers-two"),
    choice("pronoun-we", "pronoun-they", "numbers-two"),
    choice("we-go", "they-are-going", "infinitive-to-come"),
    choice("they-are-going", "we-go", "infinitive-to-go"),
    match("pronoun-we", "pronoun-they", "we-go", "they-are-going"),
    choice("we-go-too", "they-go-too", "infinitive-to-go"),
    choice("they-go-too", "we-go-too", "infinitive-to-come"),
    choice("also", "numbers-two", "lotfan"),
    listen("we-go-too", "they-go-too", "infinitive-to-come"),
    build("they-go-too", "pronoun-we", "we-go"),
    say("infinitive-to-come", "infinitive-to-go", "infinitive-to-call"),
  ],
);

word("every-day", "هر روز", "har ruz", "every day");
verb("i-go", "می‌رم", "miram", "I go", "colloquial");
verb("i-drink", "می‌خورم", "mikhoram", "I drink (with a beverage)");
word("to-work-place", "سر کار", "sar-e kâr", "to work (workplace)");
phrase("i-drink-tea-every-day", "هر روز چای می‌خورم", "har ruz chây mikhoram", "I drink tea every day.", ["every-day", "food-tea", "i-drink"], "both");
phrase("i-go-to-work-every-day", "هر روز سر کار می‌رم", "har ruz sar-e kâr miram", "I go to work every day.", ["every-day", "to-work-place", "i-go"]);

const dailyRoutines = lesson(
  "daily-conversations-daily-routines", "Talk about your routine",
  "Put har ruz up front to say what you do every day. Khordan can mean eating or drinking. With chây, mikhoram means “I drink.”",
  [27, 28, 49],
  ["every-day", "i-go", "i-drink", "to-work-place", "i-drink-tea-every-day", "i-go-to-work-every-day"],
  [
    choice("every-day", "to-work-place", "at-the-table-breakfast"),
    choice("i-go", "they-are-going", "infinitive-to-go"),
    choice("i-drink", "i-go", "infinitive-to-call"),
    choice("to-work-place", "every-day", "bus-stop"),
    match("every-day", "i-go", "i-drink", "to-work-place"),
    choice("i-drink-tea-every-day", "i-go-to-work-every-day", "food-tea-please"),
    choice("i-go-to-work-every-day", "i-drink-tea-every-day", "we-go-too"),
    say("i-go", "infinitive-to-go", "they-are-going"),
    listen("i-drink-tea-every-day", "i-go-to-work-every-day", "food-tea-please"),
    build("i-go-to-work-every-day", "food-tea", "i-drink"),
    type("every-day"),
  ],
);

verb("i-dont-go", "نمی‌رم", "nemiram", "I don’t go", "colloquial");
verb("i-dont-drink", "نمی‌خورم", "nemikhoram", "I don’t drink (with a beverage)");
word("today", "امروز", "emruz", "today");
word("coffee", "قهوه", "ghahve", "coffee");
phrase("i-dont-drink-coffee", "قهوه نمی‌خورم", "ghahve nemikhoram", "I don’t drink coffee.", ["coffee", "i-dont-drink"], "both");
phrase("im-not-going-to-work-today", "امروز سر کار نمی‌رم", "emruz sar-e kâr nemiram", "I’m not going to work today.", ["today", "to-work-place", "i-dont-go"]);

const sayingNo = lesson(
  "daily-conversations-saying-no", "Say what you don’t do",
  "For these present-tense verbs, turn mi- into nemi- to make the sentence negative. Miram means “I go” and nemiram means “I don’t go.”",
  [8, 27, 28],
  ["i-dont-go", "i-dont-drink", "today", "coffee", "i-dont-drink-coffee", "im-not-going-to-work-today"],
  [
    choice("i-dont-go", "i-go", "they-are-going"),
    choice("i-dont-drink", "i-drink", "i-dont-go"),
    choice("today", "every-day", "at-the-table-lunch"),
    choice("coffee", "food-tea", "food-water"),
    match("today", "coffee", "i-drink", "i-dont-drink"),
    choice("i-dont-drink-coffee", "i-drink-tea-every-day", "food-tea-please"),
    choice("im-not-going-to-work-today", "i-go-to-work-every-day", "i-dont-drink-coffee"),
    say("i-dont-drink", "i-dont-go", "i-drink"),
    listen("i-dont-go", "i-go", "they-are-going"),
    build("im-not-going-to-work-today", "every-day", "i-go"),
    say("today", "every-day", "coffee"),
  ],
);

word("yesterday", "دیروز", "diruz", "yesterday");
verb("i-went", "رفتم", "raftam", "I went");
verb("i-called", "زنگ زدم", "zang zadam", "I called");
verb("i-didnt-go", "نرفتم", "naraftam", "I didn’t go");
phrase("i-called-yesterday", "دیروز زنگ زدم", "diruz zang zadam", "I called yesterday.", ["yesterday", "i-called"], "both");
phrase("i-didnt-go-to-work-yesterday", "دیروز سر کار نرفتم", "diruz sar-e kâr naraftam", "I didn’t go to work yesterday.", ["yesterday", "to-work-place", "i-didnt-go"], "both");

const yesterday = lesson(
  "yesterday-and-tomorrow-yesterday", "Say what happened yesterday",
  "The past stem for raftan is raft-. Add -am for “I went.” Add na- at the front for “I didn’t go.”",
  [23],
  ["yesterday", "i-went", "i-called", "i-didnt-go", "i-called-yesterday", "i-didnt-go-to-work-yesterday"],
  [
    choice("yesterday", "today", "every-day"),
    choice("i-went", "i-didnt-go", "i-go"),
    choice("i-called", "infinitive-to-call", "i-went"),
    choice("i-didnt-go", "i-went", "i-dont-go"),
    match("yesterday", "i-went", "i-called", "i-didnt-go"),
    choice("i-called-yesterday", "i-didnt-go-to-work-yesterday", "im-not-going-to-work-today"),
    choice("i-didnt-go-to-work-yesterday", "i-called-yesterday", "im-not-going-to-work-today"),
    say("i-didnt-go", "i-went", "i-dont-go"),
    listen("i-called-yesterday", "i-didnt-go-to-work-yesterday", "im-not-going-to-work-today"),
    build("i-didnt-go-to-work-yesterday", "i-went", "today"),
    type("yesterday"),
  ],
);

word("tomorrow", "فردا", "fardâ", "tomorrow");
word("tonight", "امشب", "emshab", "tonight");
verb("i-want", "می‌خوام", "mikhâm", "I want", "colloquial");
verb("i-call", "زنگ می‌زنم", "zang mizanam", "I call");
verb("i-want-to-stay-form", "بمونم", "bemunam", "stay (after “I want to”)", "colloquial");
phrase("ill-call-tomorrow", "فردا زنگ می‌زنم", "fardâ zang mizanam", "I’ll call tomorrow.", ["tomorrow", "i-call"], "both");
phrase("i-want-to-stay-tonight", "امشب می‌خوام بمونم", "emshab mikhâm bemunam", "I want to stay tonight.", ["tonight", "i-want", "i-want-to-stay-form"]);

const makingPlans = lesson(
  "yesterday-and-tomorrow-making-plans", "Make plans",
  "In conversation a time word such as fardâ can give a present-tense verb future meaning. Use mikhâm bemunam to say “I want to stay.”",
  [39, 43, 48],
  ["tomorrow", "tonight", "i-want", "i-call", "i-want-to-stay-form", "ill-call-tomorrow", "i-want-to-stay-tonight"],
  [
    choice("tomorrow", "yesterday", "today"),
    choice("tonight", "every-day", "tomorrow"),
    choice("i-want", "i-go", "i-call"),
    choice("i-call", "i-called", "infinitive-to-call"),
    choice("i-want-to-stay-form", "i-want", "i-call"),
    match("tomorrow", "tonight", "i-want", "i-call"),
    choice("ill-call-tomorrow", "i-called-yesterday", "i-want-to-stay-tonight"),
    choice("i-want-to-stay-tonight", "ill-call-tomorrow", "i-go-to-work-every-day"),
    say("tomorrow", "yesterday", "today"),
    listen("ill-call-tomorrow", "i-called-yesterday", "i-want-to-stay-tonight"),
    build("i-want-to-stay-tonight", "tomorrow", "i-go"),
  ],
);

word("cash", "پول نقد", "pul-e naghd", "cash");
verb("you-have", "داری", "dâri", "you have (informal)");
verb("he-she-has", "داره", "dâre", "he or she has", "colloquial");
verb("i-dont-have", "ندارم", "nadâram", "I don’t have");
word("pronoun-he-she", "اون", "un", "he or she", "colloquial");
phrase("do-you-have-cash", "تو پول نقد داری؟", "to pul-e naghd dâri", "Do you have cash?", ["to", "cash", "you-have"]);
phrase("does-she-have-cash", "اون پول نقد داره؟", "un pul-e naghd dâre", "Does he or she have cash?", ["pronoun-he-she", "cash", "he-she-has"]);
phrase("i-dont-have-cash", "پول نقد ندارم", "pul-e naghd nadâram", "I don’t have cash.", ["cash", "i-dont-have"], "both");

const havingThings = lesson(
  "have-and-be-having-things", "Ask what someone has",
  "Dâshtan means “to have.” Say dâri with to (you), and dâre with un (he or she). A rising tone makes a yes-or-no question. Nadâram means “I don’t have.”",
  [3, 22],
  ["cash", "you-have", "he-she-has", "i-dont-have", "pronoun-he-she", "do-you-have-cash", "does-she-have-cash", "i-dont-have-cash"],
  [
    choice("cash", "coffee", "food-water"),
    choice("you-have", "he-she-has", "i-dont-have"),
    choice("he-she-has", "you-have", "i-dont-have"),
    choice("i-dont-have", "you-have", "he-she-has"),
    choice("pronoun-he-she", "pronoun-we", "pronoun-they"),
    match("cash", "you-have", "he-she-has", "i-dont-have"),
    choice("do-you-have-cash", "does-she-have-cash", "i-dont-have-cash"),
    choice("does-she-have-cash", "do-you-have-cash", "i-dont-have-cash"),
    choice("i-dont-have-cash", "do-you-have-cash", "does-she-have-cash"),
    listen("does-she-have-cash", "do-you-have-cash", "i-dont-have-cash"),
    build("do-you-have-cash", "he-she-has"),
    type("i-dont-have"),
  ],
);

word("pronoun-i", "من", "man", "I");
word("at-home", "خونه", "khune", "home", "colloquial");
verb("i-am", "هستم", "hastam", "I am");
verb("you-are-polite", "هستین", "hastin", "you are (polite)", "colloquial");
verb("they-arent", "نیستن", "nistan", "they aren’t", "colloquial");
phrase("i-am-at-home", "من خونه هستم", "man khune hastam", "I’m at home.", ["pronoun-i", "at-home", "i-am"]);
phrase("are-you-at-home-polite", "شما خونه هستین؟", "shomâ khune hastin", "Are you at home? (polite)", ["shoma", "at-home", "you-are-polite"]);
phrase("they-arent-at-home", "اونا خونه نیستن", "unâ khune nistan", "They aren’t at home.", ["pronoun-they", "at-home", "they-arent"]);

const beingSomewhere = lesson(
  "have-and-be-being-somewhere", "Say where someone is",
  "Budan means “to be.” Use hastam with man (I) and hastin with shomâ (polite or plural you). With unâ (they), nistan says that they aren’t there.",
  [3, 21],
  ["pronoun-i", "at-home", "i-am", "you-are-polite", "they-arent", "i-am-at-home", "are-you-at-home-polite", "they-arent-at-home"],
  [
    choice("pronoun-i", "pronoun-we", "pronoun-he-she"),
    choice("at-home", "bus-stop", "to-work-place"),
    choice("i-am", "you-are-polite", "they-arent"),
    choice("you-are-polite", "i-am", "they-arent"),
    choice("they-arent", "i-am", "you-are-polite"),
    match("at-home", "i-am", "you-are-polite", "they-arent"),
    choice("i-am-at-home", "are-you-at-home-polite", "they-arent-at-home"),
    choice("are-you-at-home-polite", "i-am-at-home", "they-arent-at-home"),
    choice("they-arent-at-home", "i-am-at-home", "are-you-at-home-polite"),
    listen("are-you-at-home-polite", "i-am-at-home", "they-arent-at-home"),
    build("they-arent-at-home", "i-am", "you-are-polite"),
  ],
);

verb("you-have-polite", "دارین", "dârin", "you have (polite)", "colloquial");
verb("we-have", "داریم", "dârim", "we have");
word("a-cup-of", "یه فنجون", "ye fenjun", "a cup of", "colloquial");
phrase("what-do-you-have", "چی دارین؟", "chi dârin", "What do you have?", ["chi", "you-have-polite"]);
phrase("we-have-tea", "چای داریم", "chây dârim", "We have tea.", ["food-tea", "we-have"], "both");
phrase("id-like-a-cup-of-tea", "یه فنجون چای می‌خوام", "ye fenjun chây mikhâm", "I’d like a cup of tea.", ["a-cup-of", "food-tea", "i-want"]);

const orderingTea = lesson(
  "cafe-and-shops-ordering-tea", "Find out what’s on offer",
  "Ask chi dârin to find out what someone has on offer. The server can answer chây dârim. Put what you want before mikhâm to order it.",
  [13, 22, 37],
  ["you-have-polite", "we-have", "a-cup-of", "what-do-you-have", "we-have-tea", "id-like-a-cup-of-tea"],
  [
    choice("you-have-polite", "we-have", "he-she-has"),
    choice("we-have", "you-have-polite", "i-dont-have"),
    choice("a-cup-of", "at-the-table-glass", "food-tea"),
    choice("what-do-you-have", "do-you-have-cash", "does-she-have-cash"),
    match("a-cup-of", "we-have", "food-tea", "you-have-polite"),
    choice("we-have-tea", "what-do-you-have", "i-dont-have-cash"),
    choice("id-like-a-cup-of-tea", "we-have-tea", "i-drink-tea-every-day"),
    say("what-do-you-have", "do-you-have-cash", "does-she-have-cash"),
    listen("we-have-tea", "what-do-you-have", "id-like-a-cup-of-tea"),
    build("id-like-a-cup-of-tea", "coffee", "we-have"),
    type("we-have"),
  ],
);

word("how-much-is-it", "چنده", "chande", "how much is it?", "colloquial");
word("receipt", "رسید", "resid", "receipt");
word("checkout-counter", "صندوق", "sandugh", "checkout counter");
verb("can-i-have", "می‌دین", "midin", "will you give…? (polite)", "colloquial");
phrase("how-much-is-this", "این چنده؟", "in chande", "How much is this?", ["family-this", "how-much-is-it"]);
phrase("where-is-the-checkout-counter", "صندوق کجاست؟", "sandugh kojâst", "Where’s the checkout counter?", ["checkout-counter", "where-is-it"], "both");
phrase("can-i-have-a-receipt", "رسید می‌دین؟", "resid midin", "Can I have a receipt?", ["receipt", "can-i-have"]);

const shoppingQuestions = lesson(
  "cafe-and-shops-shopping-questions", "Ask for a price or receipt",
  "Point to an item and ask in chande to hear the price. Use kojâst to ask where to pay. At the counter, resid midin is a polite way to ask for a receipt.",
  [9, 38, 70],
  ["how-much-is-it", "receipt", "checkout-counter", "can-i-have", "how-much-is-this", "where-is-the-checkout-counter", "can-i-have-a-receipt"],
  [
    choice("how-much-is-it", "where-is-it", "what-do-you-have"),
    choice("receipt", "cash", "checkout-counter"),
    choice("checkout-counter", "receipt", "bus-stop"),
    choice("can-i-have", "you-have-polite", "i-want"),
    match("how-much-is-it", "receipt", "checkout-counter", "can-i-have"),
    choice("how-much-is-this", "where-is-the-checkout-counter", "can-i-have-a-receipt"),
    choice("where-is-the-checkout-counter", "how-much-is-this", "can-i-have-a-receipt"),
    choice("can-i-have-a-receipt", "how-much-is-this", "where-is-the-checkout-counter"),
    say("can-i-have-a-receipt", "how-much-is-this", "where-is-the-checkout-counter"),
    listen("how-much-is-this", "can-i-have-a-receipt", "where-is-the-checkout-counter"),
    build("can-i-have-a-receipt", "cash", "you-have-polite"),
  ],
);

const units: Unit[] = [
  { id: "around-town", title: "Out and About", emoji: "📍", lessons: [gettingAttention, makingRequests] },
  { id: "everyday-verbs", title: "Everyday Verbs", emoji: "💬", lessons: [verbInfinitives, whoDoesWhat] },
  { id: "daily-conversations", title: "Daily Conversations", emoji: "☕", lessons: [dailyRoutines, sayingNo] },
  { id: "yesterday-and-tomorrow", title: "Yesterday and Tomorrow", emoji: "📅", lessons: [yesterday, makingPlans] },
  { id: "have-and-be", title: "Have and Be", emoji: "🔑", lessons: [havingThings, beingSomewhere] },
  { id: "cafe-and-shops", title: "At Cafés and Shops", emoji: "🛍️", lessons: [orderingTea, shoppingQuestions] },
];

export const conversationCourse: ContentBundle = { words, phrases, units };
