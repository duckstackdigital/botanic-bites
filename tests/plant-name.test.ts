import { describe, expect, it } from "vitest";
import { parsePlantName, plantNameText } from "~/components/store/plant-name";

/** Italics as *stars*, the common name in brackets. */
const show = (title: string) => {
  const { common, latin, rest } = parsePlantName(title);
  const name = [...latin.map((part) => (part.italic ? `*${part.text}*` : part.text)), rest].filter(Boolean).join(" ");
  return common ? `${name} [${common}]` : name;
};

describe("plant names", () => {
  it.each([
    ['Tropical Sundew-D. Venusta "Alba"', "*D.* *venusta* ‘Alba’ [Tropical Sundew]"],
    ["Tropical Pitcher-N. Ventricosa x Truncata", "*N.* *ventricosa* × *truncata* [Tropical Pitcher]"],
    ["Sarracenia Flava var. Cuprea", "*Sarracenia* *flava* var. *cuprea*"],
    ["Sarracenia “Cikizwa” Small", "*Sarracenia* ‘Cikizwa’ Small"],
    [
      "Sarracenia ‘Wilkerson’s White Knight’ × ‘Wilkerson’s Red’",
      "*Sarracenia* ‘Wilkerson’s White Knight’ × ‘Wilkerson’s Red’",
    ],
    ['Venus Flytrap "DCXL"', "Venus Flytrap ‘DCXL’"],
    ["Standard Carnivorous Plant Mix", "Standard Carnivorous Plant Mix"],
  ])("sets %s", (title, expected) => {
    expect(show(title)).toBe(expected);
  });

  it("reads as plain text in messages", () => {
    expect(plantNameText('Tropical Sundew-D. Venusta "Alba"')).toBe("Tropical Sundew D. venusta ‘Alba’");
  });
});
