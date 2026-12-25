/** One LIKE pattern per word. "*" is dropped because the API reads it as a wildcard. */
export function searchPatterns(query: string): string[] {
  return (
    query
      .toLowerCase()
      // The search column has no apostrophes either, so "judith's" and "judiths" find the same plant.
      .replace(/['‘’]/g, "")
      .replace(/\*/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8)
      .map((word) => `%${word.replace(/[\\%_]/g, "\\$&")}%`)
  );
}
