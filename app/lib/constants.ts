export const PROVINCES = [
  "Eastern Cape",
  "Free State",
  "Gauteng",
  "KwaZulu-Natal",
  "Limpopo",
  "Mpumalanga",
  "North West",
  "Northern Cape",
  "Western Cape",
] as const;

/** Stock value the database uses for "not limited". */
export const UNLIMITED_STOCK = 9999;

/** Largest quantity of one variant per cart, matching the database check. */
export const MAX_LINE_QUANTITY = 99;

/** A collection with this address becomes the place beginners are sent to. The shop works without it. */
export const BEGINNER_COLLECTION = "good-first-plants";

/** Imported search descriptions can be long. Anything saved once must stay saveable. */
export const MAX_SEO_DESCRIPTION = 2000;
