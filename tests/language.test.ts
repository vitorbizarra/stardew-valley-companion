import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { CONTENT_PT } from "../src/i18n/content.pt-BR.ts";
import { fold, gold, setLanguage, t } from "../src/i18n/index.ts";
import { UI_PT } from "../src/i18n/ui.pt-BR.ts";
import { CATEGORIES, CATEGORY_NOTES, EVENTS, ITEM_NOTES, LOCATIONS, NPC_NOTES, OTHER_PLACES, RENAMED_ITEMS } from "../src/import/curated.ts";
import type { Settings } from "../src/lib/api.ts";
import { bundleItemIds, bundleName, farmBundles } from "../src/lib/bundles.ts";
import { addDays, formatDay, formatTime, routineFor } from "../src/lib/calendar.ts";
import { noticesFor } from "../src/lib/notices.ts";
import type { CalendarData } from "../src/lib/notices.ts";
import type { Entry, EntryOf, GameDate, Season } from "../src/lib/types.ts";

const read = (file: string) =>
  JSON.parse(readFileSync(new URL(`../src-tauri/resources/${file}`, import.meta.url), "utf8")) as Entry[];
const english = read("seed.json");
const seed = read("seed.pt-BR.json");
const data: CalendarData = {
  npcs: seed.filter((e): e is EntryOf<"npc"> => e.kind === "npc"),
  events: seed.filter((e): e is EntryOf<"event"> => e.kind === "event"),
  tvRecipes: seed.filter((e): e is EntryOf<"recipe"> => e.kind === "recipe" && !!e.data.recipe?.tvWeek),
};
const settings = {
  notifyBirthdays: true, notifyFestivals: true, notifySeasonal: true, notifyReminders: true,
} as Settings;
const at = (season: Season, day: number, year = 1): GameDate => ({ year, season, day });
const titles = (date: GameDate) => noticesFor(date, data, settings).map((n) => n.title);

afterEach(() => setLanguage("en"));

test("everything written for the app has a translation", () => {
  const written = [
    ...EVENTS.flatMap((e) => [e.name, e.description, e.place, ...e.tips]),
    ...LOCATIONS.flatMap((l) => [l.name, l.region, l.description, l.hours, l.closed]),
    ...Object.values(NPC_NOTES).map((n) => n.bio),
    ...[CATEGORIES, CATEGORY_NOTES, ITEM_NOTES, OTHER_PLACES, RENAMED_ITEMS].flatMap((list) => Object.values(list)),
  ];
  assert.deepEqual(written.filter((text) => text && !Object.hasOwn(CONTENT_PT, text)), []);
});

test("translations keep the placeholders", () => {
  const names = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [text, translation] of Object.entries({ ...CONTENT_PT, ...UI_PT })) {
    assert.ok(translation, text);
    assert.deepEqual(names(translation), names(text), text);
  }
});

test("both languages describe the same entries", () => {
  assert.deepEqual(seed.map((e) => [e.id, e.kind]), english.map((e) => [e.id, e.kind]));
  const seasons = (entries: Entry[]) => entries.map((e) => ("seasons" in e.data ? e.data.seasons : null));
  assert.deepEqual(seasons(seed), seasons(english));
});

test("dates, times and prices follow the language", () => {
  setLanguage("pt-BR");
  assert.equal(formatDay(at(3, 3)), "3 de Inverno");
  assert.equal(formatTime(1330), "13:30");
  assert.equal(formatTime(2600), "2:00");
  assert.equal(gold(12.5, undefined, 1), "12,5 ouros");
  assert.equal(t("Today"), "Hoje");
  assert.equal(fold("Chirívia"), "chirivia");
});

test("notices are translated", () => {
  setLanguage("pt-BR");
  assert.equal(titles(at(2, 13))[0], "Hoje é aniversário de Abigail!");
  assert.equal(titles(at(0, 13))[0], "Hoje tem Festival do Ovo!");
  assert.ok(titles(at(0, 27)).includes("Verão começa em 2 dias"));
  assert.ok(titles(at(0, 5)).includes("A Carroça Viajante está na área"));
});

test("routines still resolve, as their keys are the game's", () => {
  setLanguage("pt-BR");
  for (const npc of data.npcs) {
    if (Object.keys(npc.data.schedule).length === 0) continue;
    for (let i = 0; i < 112; i++) {
      assert.ok(routineFor(npc.data.schedule, addDays(at(0, 1), i))?.length, `${npc.name}, day ${i + 1}`);
    }
  }
});

test("farm bundles are named in the player's language, not the save's", () => {
  const saved = [{ key: "Pantry/3", line: "Quality Crops/BO 15 1/24 5 2 254 5 2 276 5 2 270 5 2/6/3//Quality Crops", donated: [] }];
  const ids = bundleItemIds(saved);
  const own = farmBundles(saved, seed.filter((e) => ids.includes(e.id)), "pt-BR")[0]!;
  const standard = seed.find((e): e is EntryOf<"bundle"> => e.id === "bundle:Pantry/3")!;
  assert.deepEqual([own.name, own.subtitle], [standard.name, standard.subtitle]);
  assert.deepEqual(own.data, standard.data);
  assert.equal(bundleName("2,500g", "pt-BR"), "Conjunto 2.500 ouros");
  assert.equal(bundleName("Modded", "pt-BR"), "Conjunto Modded");
});
