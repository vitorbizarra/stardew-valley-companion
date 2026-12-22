/**
 * Turns decoded game files into encyclopedia entries.
 *
 * Pure and dependency-free: the app runs it on the player's own game files, and
 * `tools/build-seed.ts` runs it to produce the bundled offline seed.
 */
import { gold, translate } from "../i18n/index.ts";
import type { Language } from "../i18n/index.ts";
import { anyOf, bundleName, moneyLabel, parseBundleLine } from "../lib/bundles.ts";
import type {
  BundleData, CropData, EntryInput, FishData, ItemData, ItemSource, Kind, LocationData,
  RecipeData, Ref, ScheduleStop, Season, SpriteRef,
} from "../lib/types.ts";
import {
  CATEGORIES, CATEGORY_NOTES, EVENTS, HIDDEN_ITEMS, ITEM_NOTES, LOCATIONS, NPC_NOTES, OTHER_PLACES, RENAMED_ITEMS,
} from "./curated.ts";
import { mapSpot } from "./maps.ts";
import type { RawMapRegion } from "./maps.ts";

export type DecodedAssets = Record<string, unknown>;

interface RawObject {
  Name: string;
  DisplayName: string | null;
  Description: string | null;
  Type?: string;
  Category?: number;
  Price: number;
  Texture: string | null;
  SpriteIndex: number;
  Edibility?: number;
  ContextTags: string[] | null;
}

interface RawSpawn {
  ItemId: string | null;
  RandomItemId?: string[] | null;
  Season?: string | null;
  Condition: string | null;
}

interface RawFishRule extends RawSpawn {
  IsBossFish: boolean;
  IgnoreFishDataRequirements: boolean;
  RequireMagicBait: boolean;
}

interface RawLocation {
  Forage: RawSpawn[] | null;
  Fish: RawFishRule[] | null;
}

interface RawShopItem extends RawSpawn {
  Price: number;
  IsRecipe: boolean;
  TradeItemId: string | null;
  TradeItemAmount: number;
  UseObjectDataPrice: boolean;
  IgnoreShopPriceModifiers: boolean;
}

interface RawShop {
  Items: RawShopItem[];
  PriceModifiers: { Modification: string; Amount: number; Condition: string | null }[] | null;
}

interface RawCharacter {
  DisplayName: string;
  BirthSeason: string | null;
  BirthDay: number;
  CanBeRomanced: boolean;
  FriendsAndFamily: Record<string, string> | null;
  Home: { Location: string }[] | null;
  TextureName: string | null;
}

interface RawCrop {
  Seasons: string[];
  DaysInPhase: number[];
  RegrowDays: number;
  HarvestItemId: string | null;
  HarvestMinStack: number;
}

interface RawFruitTree {
  Seasons: string[] | null;
  Fruit: RawSpawn[] | null;
}

const SEASON_NAMES = ["spring", "summer", "fall", "winter"];
const ALL_SEASONS: Season[] = [0, 1, 2, 3];
/** Seeds that grow into random forage rather than one crop. */
const WILD_SEEDS = new Set(["495", "496", "497", "498"]);
/** Cactus seeds only grow in pots indoors. */
const INDOOR_SEEDS = new Set(["802"]);
/** Mine fish are chosen in the game's code, by floor, not in its data. */
const MINE_FISH = new Set(["158", "161", "162"]);
const TAG_LABELS: Record<string, string> = {
  book_item: "Any book",
  category_trinket: "Any trinket",
  edible_mushroom: "Any edible mushroom",
};
/** For objects without a category. */
const TYPE_LABELS: Record<string, string> = {
  Arch: "Artifact", Minerals: "Mineral", Ring: "Ring", Quest: "Quest item",
};
const SCHEDULE_KEY =
  /^(?:(?:spring|summer|fall|winter)(?:_(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|\d+))?|Mon|Tue|Wed|Thu|Fri|Sat|Sun|\d+|rain|marriage\w+)$/;

export function transform(assets: DecodedAssets, language: Language = "en"): EntryInput[] {
  const tr = (value: string, vars?: Record<string, string | number>) => translate(language, value, vars);
  /** Translated search words, added to the English ones. */
  const also = (...words: string[]) => (language === "en" ? "" : ` ${words.map((word) => tr(word)).join(" ")}`);

  const table = <T>(name: string): Record<string, T> => {
    const value = assets[name];
    if (value === null || typeof value !== "object") throw new Error(`Game file ${name} is missing`);
    return value as Record<string, T>;
  };

  const text = (value: string | null | undefined, wanted: Language = language): string => {
    if (!value) return "";
    const token = /^\[LocalizedText ([^:\s]+):([^\s\]]+)/.exec(value);
    if (!token) return value;
    const file = token[1]!.replaceAll("\\", "/");
    const lookUp = (name: string) => (assets[name] as Record<string, string> | null | undefined)?.[token[2]!];
    return (wanted === "en" ? undefined : lookUp(`${file}.${wanted}`)) ?? lookUp(file) ?? "";
  };

  const objects = table<RawObject>("Data/Objects");
  const craftables = table<RawObject>("Data/BigCraftables");
  const locations = table<RawLocation>("Data/Locations");
  const shops = table<RawShop>("Data/Shops");

  // ---- Items: one draft per object, filled in by the sections below ----

  interface Draft {
    kind: Kind;
    name: string;
    /** English name and category, which the notes in curated.ts are listed under. */
    english: string;
    englishCategory: string;
    description: string;
    categoryId: number;
    data: ItemData;
    sprite: SpriteRef;
    /** Dropped at the end when nothing else mentions it. */
    optional: boolean;
  }
  const drafts = new Map<string, Draft>();

  const addDraft = (id: string, raw: RawObject, big: boolean) => {
    const renamed = RENAMED_ITEMS[id];
    const name = renamed ? tr(renamed) : text(raw.DisplayName);
    const categoryId = raw.Category ?? 0;
    if (!name || categoryId === -999 || HIDDEN_ITEMS.has(id)) return;
    const category = CATEGORIES[String(categoryId)]
      ?? TYPE_LABELS[raw.Type ?? ""]
      ?? (big ? "Placeable" : "Item");
    const edibility = raw.Edibility ?? -300;
    drafts.set(id, {
      kind: "item",
      name,
      english: renamed ?? text(raw.DisplayName, "en"),
      englishCategory: category,
      description: text(raw.Description),
      categoryId,
      optional: big,
      sprite: big
        ? { texture: raw.Texture ?? "TileSheets/Craftables", index: raw.SpriteIndex, width: 16, height: 32 }
        : { texture: raw.Texture ?? "Maps/springobjects", index: raw.SpriteIndex, width: 16, height: 16 },
      data: {
        category: tr(category),
        // Big craftables have a price field, but shops do not buy them.
        price: big ? 0 : raw.Price,
        ...(edibility > -300 && edibility !== 0 ? { energy: Math.ceil(edibility * 2.5) } : {}),
        sources: [], usedIn: [], bundles: [], lovedBy: [], seasons: [],
      },
    });
  };
  for (const [id, raw] of Object.entries(objects)) addDraft(`(O)${id}`, raw, false);
  for (const [id, raw] of Object.entries(craftables)) addDraft(`(BC)${id}`, raw, true);

  const qualify = (id: string, big = false) => (id.startsWith("(") ? id : `${big ? "(BC)" : "(O)"}${id}`);
  const draft = (id: string | null | undefined, big = false) => (id ? drafts.get(qualify(id, big)) : undefined);
  const refTo = (id: string, count?: number, big = false): Ref | undefined => {
    const target = draft(id, big);
    if (!target) return undefined;
    return { id: `item:${qualify(id, big)}`, name: target.name, ...(count && count > 1 ? { count } : {}) };
  };
  /** An item id, a negative category number, or a context tag. */
  const looseRef = (token: string, count?: number): Ref | undefined => {
    const label = token.startsWith("-") ? CATEGORIES[token] && anyOf(CATEGORIES[token], language) : TAG_LABELS[token] && tr(TAG_LABELS[token]);
    return label ? { name: label, ...(count && count > 1 ? { count } : {}) } : refTo(token, count);
  };
  const addSource = (item: Draft, source: ItemSource) => {
    const key = JSON.stringify(source);
    if (!item.data.sources.some((s) => JSON.stringify(s) === key)) item.data.sources.push(source);
  };
  const addSeasons = (item: Draft, seasons: Season[]) => {
    item.data.seasons = ALL_SEASONS.filter((s) => item.data.seasons.includes(s) || seasons.includes(s));
  };

  // ---- Places ----

  const placeOf = new Map<string, Ref>();
  const locationData = new Map<string, LocationData>();
  const worldMap = table<RawMapRegion>("Data/WorldMap");
  for (const place of LOCATIONS) {
    for (const map of place.maps) placeOf.set(map, { id: `location:${place.id}`, name: tr(place.name) });
    const spot = mapSpot(worldMap, place.id);
    locationData.set(place.id, {
      region: tr(place.region),
      ...(spot ? { spot } : {}),
      ...(place.hours ? { hours: tr(place.hours) } : {}),
      ...(place.closed ? { closed: tr(place.closed) } : {}),
      residents: [], fish: [], forage: [], stock: [],
    });
  }
  const placeName = (map: string) =>
    placeOf.get(map)?.name ?? tr(OTHER_PLACES[map] ?? map.replace(/([a-z])([A-Z])/g, "$1 $2"));
  /** Fish bite here all year, whatever the season is in the valley. */
  const islandPlaces = new Set(
    LOCATIONS.filter((p) => p.name.startsWith("Ginger Island") || p.name === "Pirate Cove").map((p) => tr(p.name)),
  );
  const dataFor = (map: string) => {
    const id = placeOf.get(map)?.id;
    return id ? locationData.get(id.slice("location:".length)) : undefined;
  };

  // ---- Shops ----

  const recipeShops = new Map<string, string>();
  const seedPrices = new Map<string, number>();
  for (const place of LOCATIONS) {
    for (const shopId of place.shops ?? []) {
      const shop = shops[shopId];
      if (!shop) continue;
      const markup = (shop.PriceModifiers ?? [])
        .filter((m) => m.Modification === "Multiply" && !m.Condition)
        .reduce((total, m) => total * m.Amount, 1);
      const seen = new Map<string, { seasons: Season[] | undefined; targets: { seasons?: Season[] }[] }>();
      for (const stock of shop.Items) {
        const item = draft(stock.ItemId);
        if (!item || !stock.ItemId) continue;
        const id = qualify(stock.ItemId);
        const raw = id.startsWith("(BC)") ? craftables[id.slice(4)] : objects[id.slice(3)];
        const own = raw ? (stock.UseObjectDataPrice ? raw.Price : raw.Price * 2) : 0;
        const price = Math.floor((stock.Price >= 0 ? stock.Price : own) * (stock.IgnoreShopPriceModifiers ? 1 : markup));
        if (stock.IsRecipe) {
          recipeShops.set(id, price > 0
            ? tr("Sold at {place} for {price}", { place: tr(place.name), price: gold(price, language) })
            : tr("Sold at {place}", { place: tr(place.name) }));
          continue;
        }
        const seasons = seasonsIn(stock);
        const previous = seen.get(id);
        if (previous) {
          // Listed again under another condition: keep the first price, widen the seasons.
          const merged = previous.seasons && seasons
            ? ALL_SEASONS.filter((s) => previous.seasons!.includes(s) || seasons.includes(s))
            : undefined;
          previous.seasons = merged;
          for (const target of previous.targets) {
            if (merged) target.seasons = merged;
            else delete target.seasons;
          }
          continue;
        }
        const trade = stock.TradeItemId ? refTo(stock.TradeItemId, stock.TradeItemAmount) : undefined;
        const terms = {
          ...(trade ? { trade } : price > 0 ? { price } : {}),
          ...(seasons ? { seasons } : {}),
        };
        const source = { type: "shop" as const, shop: tr(place.name), ...terms };
        const line = { item: refTo(id)!, ...terms };
        item.data.sources.push(source);
        locationData.get(place.id)!.stock.push(line);
        seen.set(id, { seasons, targets: [source, line] });
        if (!trade && price > 0 && shopId !== "Joja" && !seedPrices.has(id)) seedPrices.set(id, price);
      }
    }
  }

  // ---- Foraging and fishing ----

  const fishRules = new Map<string, { map: string; rule: RawFishRule }[]>();
  for (const [map, location] of Object.entries(locations)) {
    const place = placeOf.get(map);
    if (!place) continue;
    for (const spawn of location.Forage ?? []) {
      for (const id of spawn.ItemId ? [spawn.ItemId] : spawn.RandomItemId ?? []) {
        const item = draft(id);
        if (!item) continue;
        const seasons = seasonsIn(spawn);
        addSource(item, { type: "forage", place: place.name, ...(seasons ? { seasons } : {}) });
        // Desert and island forage has no season, so it never narrows one.
        if (seasons) addSeasons(item, seasons);
        const forage = dataFor(map)!.forage;
        const line = forage.find((f) => f.item.id === `item:${qualify(id)}`);
        if (line) line.seasons = ALL_SEASONS.filter((s) => line.seasons.includes(s) || (seasons ?? ALL_SEASONS).includes(s));
        else forage.push({ item: refTo(id)!, seasons: seasons ?? ALL_SEASONS });
      }
    }
    for (const rule of location.Fish ?? []) {
      // Magic bait and festival catches are exceptions, not where a fish lives.
      if (rule.RequireMagicBait || rule.Condition?.includes("IS_PASSIVE_FESTIVAL_OPEN")) continue;
      for (const id of rule.ItemId ? [rule.ItemId] : rule.RandomItemId ?? []) {
        const key = qualify(id);
        if (!drafts.has(key)) continue;
        const list = fishRules.get(key) ?? [];
        list.push({ map, rule });
        fishRules.set(key, list);
      }
    }
  }

  for (const [rawId, line] of Object.entries(table<string>("Data/Fish"))) {
    const id = qualify(rawId);
    const item = drafts.get(id);
    if (!item) continue;
    const fields = line.split("/");
    const trap = fields[1] === "trap";
    const rules = fishRules.get(id) ?? [];
    const places = new Map<string, { place: string; seasons: Season[] }>();
    const addPlace = (map: string, seasons: Season[]) => {
      const place = placeName(map);
      const known = places.get(place)?.seasons ?? [];
      places.set(place, { place, seasons: ALL_SEASONS.filter((s) => known.includes(s) || seasons.includes(s)) });
      const fishHere = dataFor(map)?.fish;
      const ref = refTo(id)!;
      if (fishHere && !fishHere.some((f) => f.id === ref.id)) fishHere.push(ref);
    };
    for (const { map, rule } of rules) {
      addPlace(map, map === "Submarine" ? [3] : seasonsIn(rule) ?? ALL_SEASONS);
    }
    if (MINE_FISH.has(rawId)) addPlace("Mine", ALL_SEASONS);

    // Some catches skip the rules in Data/Fish and state their own conditions.
    const ownRules = rules.length > 0 && rules.every((r) => r.rule.IgnoreFishDataRequirements);
    const rainOnly = rules.length > 0 && rules.every((r) => /WEATHER \w+ .*(Rain|Storm)/.test(r.rule.Condition ?? ""));
    const fish: FishData = trap
      ? {
          trap, times: [], weather: "both", legendary: false,
          places: [{ place: tr(fields[4] === "ocean" ? "Crab pot in the ocean" : "Crab pot in fresh water"), seasons: ALL_SEASONS }],
        }
      : {
          trap,
          difficulty: Number(fields[1]),
          behavior: fields[2]!,
          times: ownRules ? [] : timeRanges(fields[5]!),
          weather: ownRules ? (rainOnly ? "rainy" : "both") : (fields[7] as FishData["weather"]),
          minLevel: Number(fields[12]) || 0,
          legendary: rules.some((r) => r.rule.IsBossFish)
            || (objects[rawId]?.ContextTags ?? []).includes("fish_legendary"),
          places: [...places.values()],
        };
    item.kind = "fish";
    item.data.fish = fish;
    for (const place of fish.places) {
      item.data.sources.push({ type: "fishing", place: place.place });
      if (!islandPlaces.has(place.place)) addSeasons(item, place.seasons);
    }
  }

  // ---- Crops and fruit trees ----

  for (const [seedId, raw] of Object.entries(table<RawCrop>("Data/Crops"))) {
    const item = draft(raw.HarvestItemId);
    const seed = refTo(seedId);
    if (!item || !seed || WILD_SEEDS.has(seedId)) continue;
    const seedPrice = seedPrices.get(qualify(seedId));
    const crop: CropData = {
      seed,
      ...(seedPrice ? { seedPrice } : {}),
      seasons: seasonList(raw.Seasons),
      days: raw.DaysInPhase.reduce((sum, days) => sum + days, 0),
      ...(raw.RegrowDays > 0 ? { regrow: raw.RegrowDays } : {}),
      sell: item.data.price,
      yields: Math.max(1, raw.HarvestMinStack),
      ...(INDOOR_SEEDS.has(seedId) ? { indoorOnly: true } : {}),
    };
    item.kind = "crop";
    item.data.crop = crop;
    addSource(item, { type: "harvest", from: seed });
    addSeasons(item, crop.seasons);
  }
  for (const [saplingId, tree] of Object.entries(table<RawFruitTree>("Data/FruitTrees"))) {
    const sapling = refTo(saplingId);
    for (const fruit of tree.Fruit ?? []) {
      const item = draft(fruit.ItemId);
      if (!item || !sapling) continue;
      addSource(item, { type: "harvest", from: sapling });
      addSeasons(item, seasonList(tree.Seasons ?? []));
    }
  }

  // ---- Monster drops ----

  const localMonsters = assets[`Data/Monsters.${language}`] as Record<string, string> | null | undefined;
  for (const [key, line] of Object.entries(table<string>("Data/Monsters"))) {
    const fields = line.split("/");
    const monster = localMonsters?.[key]?.split("/")[14] || fields[14] || tr("Monster");
    const drops = (fields[6] ?? "").split(" ");
    for (let i = 0; i < drops.length; i += 2) {
      const item = draft(drops[i]);
      if (item) addSource(item, { type: "monster", monster });
    }
  }

  // ---- Recipes ----

  const characters = table<RawCharacter>("Data/Characters");
  const unlockText = (value: string): string | undefined => {
    const [type, first, second] = value.trim().split(" ");
    if (type === "default") return tr("Known from the start");
    if (type === "f") return tr("{count} hearts with {name}", { count: second!, name: text(characters[first!]?.DisplayName) || first! });
    if (type === "s") return tr("{skill} level {level}", { skill: tr(first!), level: second! });
    return undefined;
  };

  const tvWeeks = new Map<string, number>();
  for (const [week, line] of Object.entries(table<string>("Data/TV/CookingChannel"))) {
    tvWeeks.set(line.split("/")[0]!, Number(week));
  }
  const addRecipe = (key: string, line: string, cooking: boolean) => {
    const fields = line.split("/");
    const [resultId, yields] = fields[2]!.split(" ");
    const big = !cooking && fields[3] === "true";
    const item = draft(resultId, big);
    if (!item || !resultId) return;
    const ownId = qualify(resultId, big);
    const ref = refTo(resultId, undefined, big)!;
    const ingredients: Ref[] = [];
    const parts = fields[0]!.trim().split(" ");
    for (let i = 0; i < parts.length; i += 2) {
      const token = parts[i]!;
      const ingredient = looseRef(token, Number(parts[i + 1]));
      if (!ingredient) continue;
      ingredients.push(ingredient);
      const users = token.startsWith("-")
        ? [...drafts.values()].filter((d) => d.categoryId === Number(token))
        : [draft(token)];
      for (const user of users) {
        if (user && !user.data.usedIn.some((r) => r.id === ref.id)) user.data.usedIn.push(ref);
      }
    }
    item.optional = false;
    addSource(item, { type: "craft" });
    // A few items have a second, alternative recipe; the first is the usual one.
    if (item.data.recipe) return;
    const tvWeek = cooking ? tvWeeks.get(key) : undefined;
    const recipe: RecipeData = {
      cooking,
      ingredients,
      yields: Number(yields) || 1,
      unlock: unlockText(fields[cooking ? 3 : 4] ?? "") ?? recipeShops.get(ownId)
        ?? tr(tvWeek ? "The Queen of Sauce" : "Learned through an event, quest or special shop"),
      ...(tvWeek ? { tvWeek } : {}),
    };
    item.data.recipe = recipe;
    if (item.kind === "item") item.kind = "recipe";
  };
  for (const [key, line] of Object.entries(table<string>("Data/CookingRecipes"))) addRecipe(key, line, true);
  for (const [key, line] of Object.entries(table<string>("Data/CraftingRecipes"))) addRecipe(key, line, false);

  const out: EntryInput[] = [];
  const seasonText = (season: Season) => tr(capitalize(SEASON_NAMES[season]!));
  const dayText = (season: Season, day: number | string) => tr("{season} {day}", { season: seasonText(season), day });

  // ---- Community Center ----

  for (const [key, line] of Object.entries(table<string>("Data/Bundles"))) {
    const room = key.split("/")[0]!;
    const bundle = parseBundleLine(line);
    const id = `bundle:${key}`;
    const name = bundleName(bundle.name, language);
    const items: BundleData["items"] = [];
    for (const { id: itemId, count, quality } of bundle.slots) {
      if (itemId === "-1") {
        items.push({ name: moneyLabel(count, language), seasons: [] });
        continue;
      }
      const ref = looseRef(itemId, count);
      if (!ref) continue;
      const item = draft(itemId);
      items.push({ ...ref, ...(quality ? { quality } : {}), seasons: item?.data.seasons ?? [] });
      item?.data.bundles.push({ id, name });
    }
    const reward = bundle.reward && refTo(bundle.reward.id, bundle.reward.count, bundle.reward.big);
    out.push({
      id, kind: "bundle", name, subtitle: tr(room), description: "",
      keywords: `community center bundle ${room} ${items.map((i) => i.name).join(" ")}${also("Community Center", room)}`,
      sprite: null,
      data: { room, needed: bundle.needed ?? items.length, items, ...(reward ? { reward } : {}) },
    });
  }

  // ---- Characters ----

  const tastes = table<string>("Data/NPCGiftTastes");
  const tokens = (value: string | undefined) => (value ?? "").split(" ").filter((t) => t && t !== "0");
  for (const [npcId, raw] of Object.entries(characters)) {
    const season = seasonIndex(raw.BirthSeason);
    const notes = NPC_NOTES[npcId];
    if (season === undefined || raw.BirthDay < 1) continue;
    const name = text(raw.DisplayName) || npcId;
    const fields = (tastes[npcId] ?? "").split("/");
    const personal = [1, 3, 5, 7, 9].map((i) => tokens(fields[i]));
    const claimed = new Set(personal.flat());
    // A personal taste always overrides the town-wide one for the same thing.
    const taste = (index: number, universal: string): Ref[] =>
      [...personal[index]!, ...tokens(tastes[universal]).filter((t) => !claimed.has(t))]
        .map((token) => looseRef(token))
        .filter((ref) => ref !== undefined);

    const homeMap = raw.Home?.[0]?.Location;
    const home = homeMap ? placeOf.get(homeMap) ?? { name: placeName(homeMap) } : undefined;
    const id = `npc:${npcId}`;
    for (const token of personal[0]!) draft(token)?.data.lovedBy.push({ id, name });
    if (homeMap) dataFor(homeMap)?.residents.push({ id, name });

    const birthday = dayText(season, raw.BirthDay);
    out.push({
      id, kind: "npc", name, subtitle: tr("Birthday: {day}", { day: birthday }), description: notes ? tr(notes.bio) : "",
      keywords: `villager character npc birthday ${birthday} ${home?.name ?? ""}${also("villager", "character", "birthday")}`,
      sprite: { texture: `Portraits/${raw.TextureName ?? npcId}`, index: 0, width: 64, height: 64 },
      data: {
        birthday: { season, day: raw.BirthDay },
        romance: raw.CanBeRomanced,
        ...(home ? { home } : {}),
        ...(notes?.fromYear ? { fromYear: notes.fromYear } : {}),
        loves: taste(0, "Universal_Love"),
        likes: taste(1, "Universal_Like"),
        dislikes: taste(2, "Universal_Dislike"),
        hates: taste(3, "Universal_Hate"),
        neutral: taste(4, "Universal_Neutral"),
        family: Object.entries(raw.FriendsAndFamily ?? {}).map(([other, relation]) => ({
          name: text(characters[other]?.DisplayName) || other,
          relation: text(relation),
        })),
        schedule: parseSchedules(assets[`Characters/schedules/${npcId}`], placeName, tr("Home"), placeName("FarmHouse")),
      },
    });
  }

  // ---- Events ----

  for (const event of EVENTS) {
    const { id, icon, name: englishName, description, ...rest } = event;
    const name = tr(englishName);
    const place = event.place && tr(event.place);
    const data = { ...rest, ...(place ? { place } : {}), tips: event.tips.map((tip) => tr(tip)) };
    const when = dayText(event.season, `${event.start}${event.end > event.start ? `–${event.end}` : ""}`);
    out.push({
      id: `event:${id}`, kind: "event", name, description: tr(description),
      subtitle: place ? `${when} · ${place}` : when,
      keywords: `${event.category} event ${when} ${place ?? ""}${also(event.category, "event")}${language === "en" ? "" : ` ${englishName}`}`,
      sprite: draft(icon)?.sprite ?? null,
      data,
    });
  }

  // ---- Locations ----

  for (const place of LOCATIONS) {
    const data = locationData.get(place.id)!;
    out.push({
      id: `location:${place.id}`, kind: "location", name: tr(place.name), subtitle: tr(place.region),
      description: tr(place.description), sprite: null, data,
      keywords: `location place ${place.shops ? "shop store " : ""}${place.region} ${data.residents.map((r) => r.name).join(" ")}${also("location", ...(place.shops ? ["shop"] : []), place.region)}${language === "en" ? "" : ` ${place.name}`}`,
    });
  }

  // ---- Items, now complete ----

  for (const [id, item] of drafts) {
    if (item.optional && item.data.sources.length === 0) continue;
    const { data } = item;
    const note = ITEM_NOTES[item.english] ?? (data.sources.length === 0 ? CATEGORY_NOTES[item.englishCategory] : undefined);
    if (note) data.sources.push({ type: "note", text: tr(note) });
    const base = { id: `item:${id}`, name: item.name, description: item.description, sprite: item.sprite, data };
    out.push({
      ...base,
      kind: item.kind as "item" | "fish" | "crop" | "recipe",
      subtitle: data.price > 0 ? `${data.category} · ${gold(data.price, language)}` : data.category,
      keywords: [
        item.kind, data.category,
        data.recipe ? (data.recipe.cooking ? "cooking recipe" : "crafting recipe") : "",
        ...data.seasons.map((s) => SEASON_NAMES[s]),
        ...(data.fish?.places.map((p) => p.place) ?? []),
        // The English name too: guides and wikis often use it.
        ...(language === "en" ? [] : [
          item.english, tr(item.kind), data.recipe ? tr(data.recipe.cooking ? "Cooking recipe" : "Crafting recipe") : "",
          ...data.seasons.map(seasonText),
        ]),
      ].join(" "),
    });
  }
  return out;
}

// ---- Parsers for the game's own mini-formats ----

function seasonIndex(name: string | null | undefined): Season | undefined {
  const index = SEASON_NAMES.indexOf((name ?? "").toLowerCase());
  return index < 0 ? undefined : (index as Season);
}

function seasonList(names: string[]): Season[] {
  return names.map(seasonIndex).filter((s) => s !== undefined);
}

/** Seasons an entry is limited to, or undefined when it has no such limit. */
function seasonsIn(spawn: { Season?: string | null; Condition: string | null }): Season[] | undefined {
  const own = seasonIndex(spawn.Season);
  if (own !== undefined) return [own];
  for (const clause of (spawn.Condition ?? "").split(",")) {
    const match = /^(!?)(?:LOCATION_SEASON \w+|SEASON) (.+)$/.exec(clause.trim());
    if (!match) continue;
    const listed = seasonList(match[2]!.split(" "));
    return match[1] ? ALL_SEASONS.filter((s) => !listed.includes(s)) : listed;
  }
  return undefined;
}

function timeRanges(value: string): [number, number][] {
  const numbers = value.split(" ").map(Number);
  const ranges: [number, number][] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) ranges.push([numbers[i]!, numbers[i + 1]!]);
  // 6 am to 2 am is the whole day.
  return ranges.length === 1 && ranges[0]![0] <= 600 && ranges[0]![1] >= 2600 ? [] : ranges;
}

function parseSchedules(
  raw: unknown,
  placeName: (map: string) => string,
  home: string,
  /** Home for someone who married the player. */
  farmHouse: string,
): Record<string, ScheduleStop[] | string> {
  const out: Record<string, ScheduleStop[] | string> = {};
  if (raw === null || typeof raw !== "object") return out;
  for (const [key, line] of Object.entries(raw as Record<string, string>)) {
    if (!SCHEDULE_KEY.test(key)) continue;
    const stops: ScheduleStop[] = [];
    let redirect: string | undefined;
    for (const segment of line.split("/")) {
      const words = segment.trim().split(" ");
      if (words[0] === "GOTO") {
        redirect = words[1];
        continue;
      }
      // "a900" means "arrive by 9:00" instead of "leave at 9:00".
      const time = /^a?(\d+)$/.exec(words[0] ?? "");
      if (!time || !words[1]) continue; // NOT friendship…, MAIL…
      // Without a map name the character only moves within the same place.
      if (/^\d+$/.test(words[1])) continue;
      const place = words[1] === "bed" ? (key.startsWith("marriage") ? farmHouse : home) : placeName(words[1]);
      if (stops.at(-1)?.place !== place) stops.push({ time: Number(time[1]), place });
    }
    if (stops.length > 0) out[key] = stops;
    else if (redirect && redirect !== "NO_SCHEDULE") out[key] = redirect;
  }
  return out;
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
