import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bundleItemIds, bundleMatches, farmBundles, parseBundleLine } from "../src/lib/bundles.ts";
import type { Entry, EntryOf } from "../src/lib/types.ts";

const seed = JSON.parse(
  readFileSync(new URL("../src-tauri/resources/seed.json", import.meta.url), "utf8"),
) as Entry[];
const build = (key: string, line: string): EntryOf<"bundle"> => {
  const saved = [{ key, line, donated: [] }];
  const ids = bundleItemIds(saved);
  return farmBundles(saved, seed.filter((e) => ids.includes(e.id)))[0]!;
};

test("a standard bundle from a save equals the encyclopedia's", () => {
  // From a save in Portuguese: names must still come out in English.
  const own = build("Pantry/3", "Quality Crops/BO 15 1/24 5 2 254 5 2 276 5 2 270 5 2/6/3//Plantações de Qualidade");
  const standard = seed.find((e): e is EntryOf<"bundle"> => e.id === "bundle:Pantry/3")!;
  assert.equal(own.name, standard.name);
  assert.deepEqual(own.data, standard.data);
});

test("remixed bundles use the farm's items", () => {
  const own = build("Pantry/1", "Rare Crops/O 621 1/454 1 0 417 1 0/2/1//Rare Crops");
  assert.equal(own.name, "Rare Crops Bundle");
  assert.equal(own.data.needed, 1);
  assert.deepEqual(own.data.items.map((i) => i.name), ["Ancient Fruit", "Sweet Gem Berry"]);
  assert.ok(bundleMatches(own, "sweet gem"));
  assert.ok(!bundleMatches(own, "melon"));
  assert.ok(!bundleMatches(own, " "));
});

test("slots keep their positions when an item is unknown", () => {
  const own = build("Pantry/1", "Modded/O 621 1/SomeMod_Fruit 2 0 24 1 0/2//");
  assert.deepEqual(own.data.items.map((i) => i.name), ["Unknown item (SomeMod_Fruit)", "Parsnip"]);
  assert.equal(own.data.needed, 2);
});

test("money and missing rewards are understood", () => {
  assert.equal(build("Vault/23", "2,500g/O 220 3/-1 2500 2500/4///2.500 ouros").data.items[0]!.name, "2,500g");
  assert.equal(parseBundleLine("The Missing//348 1 1/1/5//").reward, undefined);
});
