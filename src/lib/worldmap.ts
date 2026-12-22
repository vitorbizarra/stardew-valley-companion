/** Groups places into the clickable spots of a world map. */
import type { EntryOf, MapId, MapSpot } from "./types.ts";

export interface Hotspot extends MapSpot {
  key: string;
  places: EntryOf<"location">[];
}

/** Largest first, so that drawing them in order leaves small ones on top. */
export function hotspots(locations: EntryOf<"location">[], map: MapId): Hotspot[] {
  const byKey = new Map<string, Hotspot>();
  for (const place of locations) {
    const spot = place.data.spot;
    if (spot?.map !== map) continue;
    const key = [spot.x, spot.y, spot.width, spot.height].join();
    const known = byKey.get(key);
    if (known) known.places.push(place);
    else byKey.set(key, { ...spot, key, places: [place] });
  }
  return [...byKey.values()].sort((a, b) => b.width * b.height - a.width * a.height);
}
