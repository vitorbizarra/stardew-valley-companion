import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Settings } from "../src/lib/api.ts";
import { addDays, dayNumber, formatTime, harvestsLeft, queenOfSauceWeek, routineFor, weekday } from "../src/lib/calendar.ts";
import { noticesFor, upcoming } from "../src/lib/notices.ts";
import type { CalendarData } from "../src/lib/notices.ts";
import type { Entry, EntryOf, GameDate, Season } from "../src/lib/types.ts";

const seed = JSON.parse(
  readFileSync(new URL("../src-tauri/resources/seed.json", import.meta.url), "utf8"),
) as Entry[];
const data: CalendarData = {
  npcs: seed.filter((e): e is EntryOf<"npc"> => e.kind === "npc"),
  events: seed.filter((e): e is EntryOf<"event"> => e.kind === "event"),
  tvRecipes: seed.filter((e): e is EntryOf<"recipe"> => e.kind === "recipe" && !!e.data.recipe?.tvWeek),
};
const settings = {
  notifyBirthdays: true, notifyFestivals: true, notifySeasonal: true, notifyReminders: true,
} as Settings;
const at = (season: Season, day: number, year = 1): GameDate => ({ year, season, day });
const titles = (date: GameDate, s = settings) => noticesFor(date, data, s).map((n) => n.title);

test("dates roll over seasons and years", () => {
  assert.deepEqual(addDays(at(0, 28), 1), at(1, 1));
  assert.deepEqual(addDays(at(3, 28), 1), at(0, 1, 2));
  assert.equal(dayNumber(at(0, 1)), 1);
  assert.equal(weekday(1), "Mon");
  assert.equal(weekday(28), "Sun");
});

test("the clock runs past midnight", () => {
  assert.equal(formatTime(600), "6:00 am");
  assert.equal(formatTime(1330), "1:30 pm");
  assert.equal(formatTime(2400), "12:00 am");
  assert.equal(formatTime(2600), "2:00 am");
});

test("birthdays and festivals lead the notices", () => {
  assert.equal(titles(at(2, 13))[0], "Today is Abigail's birthday!");
  assert.equal(titles(at(0, 13))[0], "Today is the Egg Festival!");
  assert.equal(titles(at(2, 27))[0], "Today is Spirit's Eve!");
  assert.ok(!titles(at(2, 13), { ...settings, notifyBirthdays: false }).some((t) => t.startsWith("Today is Abigail")));
});

test("Kent has no birthday before he comes home", () => {
  assert.ok(!titles(at(0, 4, 1)).some((t) => t.includes("Kent")));
  assert.ok(titles(at(0, 4, 2)).some((t) => t.includes("Kent")));
});

test("reminders cover the season's end and Sunday TV", () => {
  assert.ok(titles(at(0, 28)).includes("Last day of Spring"));
  assert.ok(titles(at(0, 27)).includes("Summer starts in 2 days"));
  assert.ok(titles(at(0, 7)).includes("On TV: Stir Fry"));
  assert.equal(queenOfSauceWeek(at(3, 28, 2)), 32);
  assert.equal(queenOfSauceWeek(at(0, 6)), undefined);
});

test("upcoming lists the week ahead", () => {
  const names = upcoming(at(0, 12), data).flatMap((d) => d.entries.map((e) => e.name));
  assert.ok(names.includes("Egg Festival") && names.includes("Haley") && !names.includes("Vincent"));
});

test("every villager's routine resolves on every day", () => {
  for (const npc of data.npcs) {
    if (Object.keys(npc.data.schedule).length === 0) continue;
    for (let i = 0; i < 112; i++) {
      assert.ok(routineFor(npc.data.schedule, addDays(at(0, 1), i))?.length, `${npc.name}, day ${i + 1}`);
    }
  }
});

test("harvests left respects the season", () => {
  const parsnip = { seasons: [0] as Season[], days: 4 };
  assert.equal(harvestsLeft(parsnip, at(0, 24)), 1);
  assert.equal(harvestsLeft(parsnip, at(0, 25)), 0);
  assert.equal(harvestsLeft({ seasons: [1], days: 13, regrow: 4 }, at(1, 1)), 4);
  assert.equal(harvestsLeft({ seasons: [1, 2], days: 14, regrow: 4 }, at(1, 28)), 4);
});

test("links in the seed point to entries that exist", () => {
  const ids = new Set(seed.map((e) => e.id));
  const missing = new Set<string>();
  JSON.stringify(seed, (key, value: unknown) => {
    if (key === "id" && typeof value === "string" && !ids.has(value)) missing.add(value);
    return value;
  });
  assert.deepEqual([...missing], []);
  assert.equal(ids.size, seed.length);
});
