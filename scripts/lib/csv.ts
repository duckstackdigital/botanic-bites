import Papa from "papaparse";

export type CsvRow = Record<string, string>;
export type Csv = { headers: Set<string>; rows: CsvRow[] };

/** Parses CSV text with a header row. Headers are matched case-insensitively. */
export function readCsv(text: string): Csv {
  const result = Papa.parse<CsvRow>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase(),
  });
  return { headers: new Set(result.meta.fields ?? []), rows: result.data };
}

/**
 * Builds a reader for the columns of a Shopify export, which has used more than
 * one name for most of them. `aliases` lists the lower-case header names.
 */
export function columns<K extends string>(csv: Csv, aliases: Record<K, readonly string[]>) {
  const found = new Map<K, string>();
  for (const key of Object.keys(aliases) as K[]) {
    const header = aliases[key].find((name) => csv.headers.has(name));
    if (header) found.set(key, header);
  }
  return {
    has: (key: K) => found.has(key),
    get: (row: CsvRow, key: K): string => {
      const header = found.get(key);
      return header ? (row[header] ?? "").trim() : "";
    },
  };
}

/** Shopify puts an apostrophe before numbers so spreadsheets keep leading zeros. */
export const unquote = (value: string) => value.replace(/^'/, "");
