import { cn } from "~/lib/utils";

export type PlantNameParts = {
  /** "Tropical Sundew", or null when the title has no common name. */
  common: string | null;
  /** The scientific name in order, each piece marked for italics or not. Empty for soil mixes and the like. */
  latin: { text: string; italic: boolean }[];
  /** Whatever follows the scientific name: cultivar, location, size. */
  rest: string;
};

const GENERA =
  "Aldrovanda|Brocchinia|Byblis|Cephalotus|Darlingtonia|Dionaea|Drosera|Drosophyllum|Genlisea|Heliamphora|Nepenthes|Pinguicula|Roridula|Sarracenia|Utricularia";
/** A genus, in full or as an initial, at the start of the title or after a common name. */
const GENUS = new RegExp(`(?:^|[\\s\\-–])((?:${GENERA})\\b|[BCDHNPSU]\\.)(?=\\s|$)`);
/** The species: the next word, unless it is an ordinary word for what is being sold. */
const EPITHET =
  /^\s+(?!(?:seeds?|plants?|mix|pack|hybrids?|species|collection|small|medium|large)\b)([a-z]{3,}(?:-[a-z]+)?)(?=\s|$)/i;
const LINK = /^\s+(var|subsp|ssp|f|x|×)\.?\s+([A-Za-z]{3,})(?=\s|$)/;

/**
 * Splits a product title into its common name, scientific name and the rest.
 * Relies on the shop's own habit: cultivar names are in quotes ("Alba"), species names are not.
 */
export function parsePlantName(title: string): PlantNameParts {
  const match = GENUS.exec(title);
  if (!match) return { common: null, latin: [], rest: tidyQuotes(title) };
  const genus = match[1];
  const start = match.index + match[0].length - genus.length;
  let rest = title.slice(start + genus.length);
  const latin = [{ text: genus, italic: true }];

  const species = EPITHET.exec(rest);
  if (species) {
    latin.push({ text: species[1].toLowerCase(), italic: true });
    rest = rest.slice(species[0].length);
    for (let link = LINK.exec(rest); link; link = LINK.exec(rest)) {
      const rank = link[1].toLowerCase();
      latin.push(
        { text: rank === "x" || rank === "×" ? "×" : `${rank}.`, italic: false },
        { text: link[2].toLowerCase(), italic: true },
      );
      rest = rest.slice(link[0].length);
    }
  }
  const common = title.slice(0, start).replace(/[\s\-–]+$/, "");
  return { common: common || null, latin, rest: tidyQuotes(rest.replace(/^\s*–\s*/, " ").trim()) };
}

/** Cultivars are written in single curly quotes, whichever quotes were typed. */
function tidyQuotes(text: string): string {
  return (
    text
      .replace(/["“”]([^"“”]+)["“”]/g, "‘$1’")
      // A closing quote ends a word, unlike the apostrophe in ‘Wilkerson’s Red’.
      .replace(/(^|\s)['‘]([^"“”]+?)['’](?=\s|$)/g, "$1‘$2’")
  );
}

/** The same name as plain text, for messages and labels. */
export function plantNameText(title: string): string {
  const { common, latin, rest } = parsePlantName(title);
  return [common, ...latin.map((part) => part.text), rest].filter(Boolean).join(" ");
}

type Props = {
  title: string;
  /** stacked: scientific name first, common name under it. inline: one line of running text. */
  layout?: "stacked" | "inline";
  className?: string;
};

/** A product title set the way a plant label is: species in italics, cultivar upright. */
export function PlantName({ title, layout = "stacked", className }: Props) {
  const { common, latin, rest } = parsePlantName(title);
  if (!latin.length) return <span className={className}>{rest}</span>;
  const scientific = (
    <>
      {latin.map((part, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a name never change order
        <span key={index} className={part.italic ? "italic" : undefined}>
          {/* Keeps "D." on the same line as the species it belongs to. */}
          {index > 0 && (index === 1 ? "\u00a0" : " ")}
          {part.text}
        </span>
      ))}
      {rest && ` ${rest}`}
    </>
  );
  if (layout === "inline") {
    return (
      <span className={className}>
        {common && `${common} `}
        {scientific}
      </span>
    );
  }
  return (
    <span className={cn("block", className)}>
      <span className="block">{scientific}</span>
      {common && <span className="text-muted-foreground block text-sm">{common}</span>}
    </span>
  );
}
