import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { plantKind } from "~/components/store/plant-kinds";

describe("plant drawings", () => {
  it.each([
    ["Venus Flytraps", "venus-flytrap"],
    ["Trumpet Pitcher Plants", "trumpet-pitcher"],
    ["Tropical Pitcher Plants", "tropical-pitcher"],
    ["Tropical Sundews", "tropical-sundew"],
    ["Temperate Sundews", "temperate-sundew"],
    ["Butterworts", "butterwort"],
    ["Sun Pitchers", "sun-pitcher"],
    ["Soil mixes", "soil-mix"],
    ["substrates", "soil-mix"],
    ["How to Care for a Venus Flytrap (Dionaea muscipula)", "venus-flytrap"],
    ["How to Care for Temperate Sundews (Drosera)", "temperate-sundew"],
    ["How to Care for Tropical Pitcher Plants (Nepenthes)", "tropical-pitcher"],
    ["How to Care for Sun Pitchers (Heliamphora)", "sun-pitcher"],
    ["How to Care for the Albany Pitcher Plant (Cephalotus follicularis)", "albany-pitcher"],
  ])("%s gets the %s drawing", (title, art) => {
    expect(plantKind(title)?.art).toBe(art);
    expect(existsSync(`public/plants/${art}.svg`)).toBe(true);
  });

  it("leaves other collections to their photos", () => {
    expect(plantKind("Gift bundles")).toBeNull();
    expect(plantKind("Shop all")).toBeNull();
  });
});
