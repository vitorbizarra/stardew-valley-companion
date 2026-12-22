/** Community Center bundles, in the format shared by Data/Bundles and the save file. */
import { CATEGORIES } from "../import/curated.ts";
import { BUNDLES_PT } from "../i18n/content.pt-BR.ts";
import { currentLanguage, fold, translate } from "../i18n/index.ts";
import type { Language } from "../i18n/index.ts";
import type { SavedBundle } from "./api.ts";
import type { Entry, EntryOf, Ref } from "./types.ts";

const QUALITY: Record<string, string> = { "1": "silver", "2": "gold", "3": "iridium" };

export interface BundleLine {
  /** The game's own English name; `displayName` follows the game's language. */
  name: string;
  displayName: string;
  /** How many slots complete the bundle, when not all of them. */
  needed?: number;
  /** `id` is an item, a negative category, or "-1" for money. */
  slots: { id: string; count: number; quality?: string }[];
  reward?: { id: string; count: number; big: boolean };
}

/** Reads "name/reward/id count quality …/color/needed//display name". */
export function parseBundleLine(line: string): BundleLine {
  const fields = line.split("/");
  const parts = (fields[2] ?? "").split(" ").filter(Boolean);
  const slots: BundleLine["slots"] = [];
  for (let i = 0; i + 2 < parts.length; i += 3) {
    const quality = QUALITY[parts[i + 2]!];
    slots.push({ id: parts[i]!, count: Number(parts[i + 1]), ...(quality ? { quality } : {}) });
  }
  const [rewardType, rewardId, rewardCount] = (fields[1] ?? "").split(" ");
  const needed = Number(fields[4]);
  return {
    name: fields[0]!,
    displayName: fields[6] || fields[0]!,
    ...(needed ? { needed } : {}),
    slots,
    ...(rewardId ? { reward: { id: rewardId, count: Number(rewardCount), big: rewardType === "BO" } } : {}),
  };
}

export const moneyLabel = (amount: number, language: Language): string =>
  translate(language, "{amount}g", { amount: amount.toLocaleString(language === "en" ? "en-US" : language) });

/** "Any gem", for slots, recipes and tastes that accept a whole category. */
export function anyOf(category: string, language: Language): string {
  const name = translate(language, category);
  return translate(language, "Any {category}", { category: language === "en" ? name.toLowerCase() : name });
}

/** `name` is the game's English one: the save's own follows whatever language it was made in. */
export function bundleName(name: string, language: Language): string {
  const money = /^([\d,]+)g$/.exec(name);
  const local = money
    ? moneyLabel(Number(money[1]!.replaceAll(",", "")), language)
    : (language === "pt-BR" && BUNDLES_PT[name]) || name;
  return translate(language, "{name} Bundle", { name: local });
}

const itemEntryId = (id: string, big = false) => `item:${id.startsWith("(") ? id : `${big ? "(BC)" : "(O)"}${id}`}`;

/** The entries needed to describe these bundles. */
export function bundleItemIds(saved: SavedBundle[]): string[] {
  const ids = new Set<string>();
  for (const { line } of saved) {
    const { slots, reward } = parseBundleLine(line);
    for (const slot of slots) if (!slot.id.startsWith("-")) ids.add(itemEntryId(slot.id));
    if (reward) ids.add(itemEntryId(reward.id, reward.big));
  }
  return [...ids];
}

/**
 * The farm's own bundles, which differ from the standard ones when remixed.
 * Slots keep the save's order and number, because donations refer to them by
 * position; an unknown item therefore stays, under its id.
 */
export function farmBundles(saved: SavedBundle[], items: Entry[], language: Language = currentLanguage()): EntryOf<"bundle">[] {
  const byId = new Map(items.map((entry) => [entry.id, entry]));
  const refTo = (id: string, count: number): Ref | undefined => {
    const entry = byId.get(id);
    return entry && { id, name: entry.name, ...(count > 1 ? { count } : {}) };
  };
  return saved.map(({ key, line }) => {
    const room = key.split("/")[0]!;
    const bundle = parseBundleLine(line);
    const slots = bundle.slots.map(({ id, count, quality }) => {
      if (id === "-1") return { name: moneyLabel(count, language), seasons: [] };
      const category = CATEGORIES[id];
      const entry = byId.get(itemEntryId(id));
      return {
        ...(refTo(itemEntryId(id), count)
          ?? { name: category ? anyOf(category, language) : translate(language, "Unknown item ({id})", { id }), ...(count > 1 ? { count } : {}) }),
        ...(quality ? { quality } : {}),
        seasons: entry && "seasons" in entry.data ? entry.data.seasons : [],
      };
    });
    const reward = bundle.reward && refTo(itemEntryId(bundle.reward.id, bundle.reward.big), bundle.reward.count);
    return {
      id: `bundle:${key}`, kind: "bundle", name: bundleName(bundle.name, language), subtitle: translate(language, room), description: "",
      data: { room, needed: bundle.needed ?? slots.length, items: slots, ...(reward ? { reward } : {}) },
    };
  });
}

/** Every word must start a word of the bundle's name, room or items. */
export function bundleMatches(bundle: EntryOf<"bundle">, query: string): boolean {
  const split = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const words = split(query);
  const text = split([bundle.name, bundle.subtitle, ...bundle.data.items.map((i) => i.name)].join(" "));
  return words.length > 0 && words.every((word) => text.some((t) => t.startsWith(word)));
}
