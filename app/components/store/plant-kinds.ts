import { mentions } from "./matching";

/** Each name is also the file name of its drawing in public/plants. */
export type PlantArtName =
  | "venus-flytrap"
  | "trumpet-pitcher"
  | "tropical-pitcher"
  | "sun-pitcher"
  | "albany-pitcher"
  | "tropical-sundew"
  | "temperate-sundew"
  | "butterwort"
  | "soil-mix";

export type PlantKind = {
  art: PlantArtName;
  /** Finishes a collection card in one line. */
  line: string;
  /** Any one of these in a title or address is a match. The first kind that matches wins. */
  subjects: string[];
  /** Pots, soil and the like: kept out of plant-only lists. */
  supply?: true;
};

const KINDS: PlantKind[] = [
  {
    art: "venus-flytrap",
    line: "Snaps shut on its prey",
    subjects: ["venus flytrap", "flytrap", "dionaea"],
  },
  {
    art: "albany-pitcher",
    line: "Small, slow and toothy",
    subjects: ["albany pitcher", "cephalotus"],
  },
  {
    art: "sun-pitcher",
    line: "Lures with a nectar spoon",
    subjects: ["sun pitcher", "heliamphora"],
  },
  {
    art: "trumpet-pitcher",
    line: "Tall tubes, no way back up",
    subjects: ["trumpet pitcher", "sarracenia"],
  },
  {
    art: "tropical-pitcher",
    line: "Hangs its traps from its leaves",
    subjects: ["tropical pitcher", "nepenthes"],
  },
  {
    art: "temperate-sundew",
    line: "Forked leaves, sticky all over",
    subjects: ["temperate sundew"],
  },
  {
    art: "tropical-sundew",
    line: "Glistens, grips and curls",
    subjects: ["tropical sundew", "sundew", "drosera"],
  },
  {
    art: "butterwort",
    line: "Flypaper leaves, pretty flowers",
    subjects: ["butterwort", "pinguicula"],
  },
  {
    art: "soil-mix",
    line: "Blended without fertiliser",
    subjects: ["soil", "substrate"],
    supply: true,
  },
];

/** Works out which plant a collection, guide or product is about from its title or address. */
export function plantKind(text: string): PlantKind | null {
  return KINDS.find((kind) => kind.subjects.some((subject) => mentions(text, subject))) ?? null;
}
