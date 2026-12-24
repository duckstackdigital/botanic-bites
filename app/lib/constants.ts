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
