/** The two world maps of the game's menu, and where each place is on them. */
import type { MapId, MapSpot, SpriteRef } from "../lib/types.ts";

export const MAP_SIZE = { width: 300, height: 180 };

/** Images to import, by sprite id. The valley has one per season. */
export const MAP_SPRITES: Record<string, SpriteRef> = {
  "map:Valley:0": sheet("map"),
  "map:Valley:1": sheet("map_summer"),
  "map:Valley:2": sheet("map_fall"),
  "map:Valley:3": sheet("map_winter"),
  "map:GingerIsland": sheet("map_island"),
};

function sheet(name: string): SpriteRef {
  return { texture: `LooseSprites/${name}`, index: 0, ...MAP_SIZE };
}

/**
 * Location entry id -> its spot in Data/WorldMap: `Area`, `Area/Tooltip` or
 * `Area@Location`. Places the map does not show share the spot that leads there.
 */
const SPOTS: Record<string, string> = {
  Town: "Town",
  SeedShop: "Town/PierreStore_InitialHours",
  Blacksmith: "Town/Blacksmith",
  Saloon: "Town/Saloon",
  Hospital: "Town/Hospital",
  ArchaeologyHouse: "Town/Museum",
  ManorHouse: "Town/ManorHouse",
  CommunityCenter: "Town/CommunityCenter",
  JojaMart: "Town/JojaMart_Open",
  // Replaces JojaMart or the Community Center, depending on the player's route.
  MovieTheater: "Town/JojaMart_Open",
  HaleyHouse: "Town/HaleyHouse",
  SamHouse: "Town/SamHouse",
  JoshHouse: "Town/AlexHouse",
  Trailer: "Town/Trailer",
  Sewer: "Town/Sewer",
  Beach: "Beach",
  FishShop: "Beach/FishShop_DefaultHours",
  ElliottHouse: "Beach/ElliottCabin",
  Submarine: "BeachNightMarket@Submarine",
  Mountain: "Mountain",
  ScienceHouse: "Mountain/Carpenter",
  AdventureGuild: "Mountain/AdventureGuild",
  Mine: "Mountain/Mines",
  Tent: "Mountain/Tent",
  LeoTreeHouse: "Mountain",
  Railroad: "Railroad/Railroad",
  WitchSwamp: "Railroad/Railroad",
  BathHouse: "Railroad/Spa",
  Forest: "Forest",
  AnimalShop: "Forest/MarnieRanch",
  LeahHouse: "Forest/LeahCottage",
  WizardHouse: "Forest/WizardTower",
  BugLand: "Forest/SewerPipe",
  Woods: "SecretWoods/Default",
  Backwoods: "Backwoods",
  BusStop: "BusStop",
  Desert: "Desert",
  SandyHouse: "Desert",
  SkullCave: "Desert",
  IslandSouth: "South",
  IslandWest: "West",
  IslandNorth: "North",
  IslandEast: "East",
  IslandSouthEastCave: "SouthEast/PirateCove",
  Caldera: "North/Volcano",
};

type Rect = [x: number, y: number, width: number, height: number];

export interface RawMapRegion {
  MapAreas: {
    Id: string;
    PixelArea: Rect;
    Tooltips: { Id: string; PixelArea: Rect }[] | null;
    WorldPositions: { LocationName: string | null; MapPixelArea: Rect }[] | null;
  }[];
}

/** Undefined when a game update moved or renamed the spot; the rest still works. */
export function mapSpot(regions: Record<string, RawMapRegion>, locationId: string): MapSpot | undefined {
  const match = /^(\w+)(?:([/@])(\w+))?$/.exec(SPOTS[locationId] ?? "");
  if (!match) return undefined;
  const [, areaId, separator, name] = match;
  for (const map of ["Valley", "GingerIsland"] satisfies MapId[]) {
    const area = regions[map]?.MapAreas.find((a) => a.Id === areaId);
    if (!area) continue;
    const own = separator === "/" ? area.Tooltips?.find((t) => t.Id === name)?.PixelArea
      : separator === "@" ? area.WorldPositions?.find((p) => p.LocationName === name)?.MapPixelArea
        : area.PixelArea;
    if (!own) return undefined;
    // The game writes an empty rectangle for "the whole area".
    const [x, y, width, height] = own[2] > 0 ? own : area.PixelArea;
    return { map, x, y, width, height };
  }
  return undefined;
}
