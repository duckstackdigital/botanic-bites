/** Draws the plant icons on the collection and care guide cards into public/plants. Run it after changing a shape or colour. */
import { mkdirSync, writeFileSync } from "node:fs";
import { PLANTS } from "./plants";

const folder = new URL("../../public/plants/", import.meta.url);
mkdirSync(folder, { recursive: true });

for (const [name, draw] of Object.entries(PLANTS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" aria-hidden="true">${draw()}</svg>\n`;
  writeFileSync(new URL(`${name}.svg`, folder), svg);
  console.log(`${name}.svg  ${(svg.length / 1024).toFixed(1)} kB`);
}
