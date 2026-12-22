/** Shapes shared by the importer, the database and the UI. */

export type Season = 0 | 1 | 2 | 3;

export interface GameDate {
  year: number;
  season: Season;
  day: number;
}

export type Kind = "npc" | "item" | "fish" | "crop" | "recipe" | "location" | "event" | "bundle";

/** A link to another entry. Without `id` it is plain text ("Any vegetable"). */
export interface Ref {
  id?: string;
  name: string;
  count?: number;
}

export interface NpcData {
  birthday: { season: Season; day: number };
  romance: boolean;
  home?: Ref;
  /** First year the character lives in town, when not the first. */
  fromYear?: number;
  loves: Ref[];
  likes: Ref[];
  neutral: Ref[];
  dislikes: Ref[];
  hates: Ref[];
  family: { name: string; relation: string }[];
  /** Keyed like the game's files: `spring`, `Mon`, `fall_Mon`, `15`, `rain`, `marriage_Mon`… */
  schedule: Record<string, ScheduleStop[] | string>;
}

export interface ScheduleStop {
  time: number;
  place: string;
}

export type ItemSource =
  | { type: "shop"; shop: string; price?: number; trade?: Ref; seasons?: Season[] }
  | { type: "forage"; place: string; seasons?: Season[] }
  | { type: "fishing"; place: string }
  | { type: "harvest"; from: Ref }
  | { type: "monster"; monster: string }
  | { type: "craft" }
  /** Written by hand, for things the game decides in code. */
  | { type: "note"; text: string };

export interface RecipeData {
  cooking: boolean;
  ingredients: Ref[];
  yields: number;
  unlock: string;
  /** Week (1–32) of the two-year "Queen of Sauce" cycle. */
  tvWeek?: number;
}

export interface FishData {
  trap: boolean;
  difficulty?: number;
  behavior?: string;
  /** Pairs of game times: [[600, 1900]]. Empty means any time. */
  times: [number, number][];
  weather: "sunny" | "rainy" | "both";
  minLevel?: number;
  legendary: boolean;
  places: { place: string; seasons: Season[] }[];
}

export interface CropData {
  seed: Ref;
  seedPrice?: number;
  seasons: Season[];
  days: number;
  regrow?: number;
  /** Sale price of one basic-quality harvest. */
  sell: number;
  yields: number;
  indoorOnly?: boolean;
}

export interface ItemData {
  category: string;
  price: number;
  energy?: number;
  sources: ItemSource[];
  usedIn: Ref[];
  bundles: Ref[];
  lovedBy: Ref[];
  seasons: Season[];
  recipe?: RecipeData;
  fish?: FishData;
  crop?: CropData;
}

export interface EventData {
  category: "festival" | "seasonal";
  season: Season;
  start: number;
  end: number;
  place?: string;
  opens?: number;
  closes?: number;
  tips: string[];
}

export interface BundleData {
  room: string;
  /** How many of `items` complete the bundle. */
  needed: number;
  items: (Ref & { quality?: string; seasons: Season[] })[];
  reward?: Ref;
}

export type MapId = "Valley" | "GingerIsland";

/** A rectangle on a world map, in the image's own pixels. */
export interface MapSpot {
  map: MapId;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LocationData {
  region: string;
  spot?: MapSpot;
  hours?: string;
  closed?: string;
  residents: Ref[];
  fish: Ref[];
  forage: { item: Ref; seasons: Season[] }[];
  stock: { item: Ref; price?: number; trade?: Ref; seasons?: Season[] }[];
}

export interface DataByKind {
  npc: NpcData;
  item: ItemData;
  fish: ItemData;
  crop: ItemData;
  recipe: ItemData;
  location: LocationData;
  event: EventData;
  bundle: BundleData;
}

interface EntryBase<K extends Kind> {
  id: string;
  kind: K;
  name: string;
  subtitle: string;
  description: string;
  data: DataByKind[K];
}

export type EntryOf<K extends Kind> = { [P in K]: EntryBase<P> }[K];
export type Entry = EntryOf<Kind>;

export interface SpriteRef {
  texture: string;
  /** Position in a sheet of equally sized sprites. */
  index: number;
  /** Top left corner, for art that is not on such a grid. Replaces `index`. */
  origin?: [x: number, y: number];
  width: number;
  height: number;
}

export type EntryInput = Entry & { keywords: string; sprite: SpriteRef | null };
