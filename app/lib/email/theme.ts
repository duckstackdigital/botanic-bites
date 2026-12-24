import css from "~/theme.css?raw";

/** Theme tokens the email templates use. Each must be a 6-digit hex colour in theme.css. */
const COLOR_NAMES = [
  "background",
  "foreground",
  "card",
  "primary",
  "primary-foreground",
  "muted",
  "muted-foreground",
  "brand",
  "highlight",
  "border",
] as const;

export type EmailColors = Record<(typeof COLOR_NAMES)[number], string>;

export type EmailTheme = {
  colors: EmailColors;
  radius: number;
  fonts: { heading: string; body: string };
};

// Mail apps rarely load web fonts, so each stack ends in fonts that ship with phones and computers.
const FALLBACK = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function parseTheme(source: string): EmailTheme {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const tokens = new Map<string, string>();
  for (const match of text.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    // The first definition is the :root one.
    if (!tokens.has(match[1])) tokens.set(match[1], match[2].trim());
  }
  const colors = {} as EmailColors;
  for (const name of COLOR_NAMES) {
    const value = tokens.get(name);
    if (!value || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`theme.css needs --${name} as a 6-digit hex colour`);
    colors[name] = value;
  }
  const firstFont = (name: string) => {
    const family = tokens.get(name)?.split(",")[0]?.trim().replaceAll('"', "'");
    return family ? `${family}, ${FALLBACK}` : FALLBACK;
  };
  const radius = tokens.get("radius") ?? "";
  return {
    colors,
    radius: Math.round(Number.parseFloat(radius) * (radius.endsWith("rem") ? 16 : 1)) || 0,
    fonts: { heading: firstFont("font-heading"), body: firstFont("font-body") },
  };
}

export const emailTheme = parseTheme(css);
