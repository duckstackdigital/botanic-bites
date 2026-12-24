/** Words that appear in too many titles to say what a guide or collection is about. */
const GENERIC = new Set([
  "a",
  "and",
  "the",
  "to",
  "for",
  "of",
  "your",
  "how",
  "care",
  "guide",
  "plant",
  "carnivorous",
  "all",
  "shop",
  "new",
]);

function subjectWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((word) => word.replace(/s$/, ""))
    .filter((word) => word && !GENERIC.has(word));
}

/** True when every distinctive word of `subject` ("Pitcher plants") appears in `text` ("Caring for pitcher plants"). */
export function mentions(text: string, subject: string): boolean {
  const words = new Set(subjectWords(text));
  const wanted = subjectWords(subject);
  return wanted.length > 0 && wanted.every((word) => words.has(word));
}

export const isAllCollection = (handle: string) => handle === "all" || handle === "shop-all";
