import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MAP_SIZE, mapSpot } from "../src/import/maps.ts";
import type { RawMapRegion } from "../src/import/maps.ts";
import type { Entry, EntryOf } from "../src/lib/types.ts";
import { hotspots } from "../src/lib/worldmap.ts";

const seed = JSON.parse(
  readFileSync(new URL("../src-tauri/resources/seed.json", import.meta.url), "utf8"),
) as Entry[];
const locations = seed.filter((e): e is EntryOf<"location"> => e.kind === "location");

test("every place has a spot inside its map", () => {
  for (const { name, data: { spot } } of locations) {
    assert.ok(spot, `${name} is not on a map`);
    assert.ok(spot.width > 0 && spot.height > 0, name);
    assert.ok(spot.x >= 0 && spot.x + spot.width <= MAP_SIZE.width, name);
    assert.ok(spot.y >= 0 && spot.y + spot.height <= MAP_SIZE.height, name);
  }
});

test("shared spots list all their places and small spots come last", () => {
  const spots = hotspots(locations, "Valley");
  const desert = spots.find((s) => s.places.some((p) => p.id === "location:Desert"))!;
  assert.deepEqual(desert.places.map((p) => p.name).sort(), ["Calico Desert", "Oasis", "Skull Cavern"]);
  const index = (id: string) => spots.findIndex((s) => s.places.some((p) => p.id === id));
  assert.ok(index("location:Town") < index("location:SeedShop"));
  assert.ok(hotspots(locations, "GingerIsland").every((s) => s.map === "GingerIsland"));
});

test("a spot the game no longer has is left out", () => {
  const regions: Record<string, RawMapRegion> = {
    Valley: { MapAreas: [{ Id: "Town", PixelArea: [1, 2, 3, 4], Tooltips: null, WorldPositions: null }] },
  };
  assert.deepEqual(mapSpot(regions, "Town"), { map: "Valley", x: 1, y: 2, width: 3, height: 4 });
  assert.equal(mapSpot(regions, "Saloon"), undefined);
  assert.equal(mapSpot(regions, "Nowhere"), undefined);
});
