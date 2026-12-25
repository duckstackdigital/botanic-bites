const TIME_ZONE = "Africa/Johannesburg";

const rand = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", minimumFractionDigits: 2 });

/** 45000 -> "R450", 12950 -> "R129.50". Amounts are always stored as whole cents. */
export function formatMoney(cents: number): string {
  const parts = rand.formatToParts(cents / 100);
  const text = parts
    .map((part) => {
      if (part.type === "group") return " ";
      if (part.type === "decimal") return ".";
      if (part.type === "literal") return "";
      return part.value;
    })
    .join("");
  return cents % 100 === 0 ? text.replace(/\.00$/, "") : text;
}

/** The most cents a database amount can hold, about R21 million. */
const MAX_CENTS = 2_147_483_647;

/** "129.50" -> 12950. Returns null when the text is not an amount, or is too large to store. */
export function parseMoney(text: string): number | null {
  const cleaned = text.replace(/[R\s]/gi, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents <= MAX_CENTS ? cents : null;
}

/** 12950 -> "129.50", for money inputs. */
export function centsToInput(cents: number | null | undefined): string {
  return cents == null ? "" : (cents / 100).toFixed(2);
}

export function formatDate(value: string | Date): string {
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function formatDateTime(value: string | Date): string {
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

/** ISO timestamp -> value for <input type="datetime-local"> in South African time. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return "";
  return new Date(new Date(value).getTime() + 2 * 3600_000).toISOString().slice(0, 16);
}

/** Value of <input type="datetime-local"> (South African time) -> ISO timestamp. Null when it is empty or no real date. */
export function fromLocalInput(value: string): string | null {
  // Some browsers add seconds.
  const date = new Date(`${value.slice(0, 16)}:00+02:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function pluralise(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
