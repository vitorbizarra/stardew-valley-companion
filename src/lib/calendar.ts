/** CalendarService: date arithmetic and formatting. Pure functions. */
import { currentLanguage, t } from "../i18n/index.ts";
import type { EntryOf, GameDate, ScheduleStop, Season } from "./types.ts";

/** Also the names the game uses in its data; show them through `t`. */
export const SEASONS = ["Spring", "Summer", "Fall", "Winter"] as const;
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const DAYS_PER_SEASON = 28;
const DAYS_PER_YEAR = DAYS_PER_SEASON * 4;

/** Days since the save began; Spring 1 of year 1 is day 1, as in the game. */
export function dayNumber(date: GameDate): number {
  return (date.year - 1) * DAYS_PER_YEAR + date.season * DAYS_PER_SEASON + date.day;
}

export function addDays(date: GameDate, days: number): GameDate {
  const index = Math.max(0, dayNumber(date) + days - 1);
  return {
    year: Math.floor(index / DAYS_PER_YEAR) + 1,
    season: (Math.floor(index / DAYS_PER_SEASON) % 4) as Season,
    day: (index % DAYS_PER_SEASON) + 1,
  };
}

/** Every season starts on a Monday. */
export function weekday(day: number): (typeof WEEKDAYS)[number] {
  return WEEKDAYS[(day - 1) % 7]!;
}

export function formatDay(date: Pick<GameDate, "season" | "day">): string {
  return t("{season} {day}", { season: t(SEASONS[date.season]), day: date.day });
}

/** 1330 -> "1:30 pm", or "13:30" in Portuguese. The game's day runs past midnight, up to 2600. */
export function formatTime(time: number): string {
  const hours = Math.floor(time / 100);
  const minutes = String(time % 100).padStart(2, "0");
  if (currentLanguage() === "pt-BR") return `${hours % 24}:${minutes}`;
  const suffix = hours % 24 < 12 ? "am" : "pm";
  return `${hours % 12 || 12}:${minutes} ${suffix}`;
}

export function formatSeasons(seasons: Season[]): string {
  return seasons.length === 0 || seasons.length === 4 ? t("All year") : seasons.map((s) => t(SEASONS[s])).join(", ");
}

export const hasBirthday = (npc: EntryOf<"npc">, date: GameDate): boolean =>
  npc.data.birthday.season === date.season
  && npc.data.birthday.day === date.day
  && date.year >= (npc.data.fromYear ?? 1);

export const isEventDay = (event: EntryOf<"event">, date: GameDate): boolean =>
  event.data.season === date.season && date.day >= event.data.start && date.day <= event.data.end;

/** Week of the two-year "Queen of Sauce" cycle that airs on this day, if it is a Sunday. */
export function queenOfSauceWeek(date: GameDate): number | undefined {
  if (date.day % 7 !== 0) return undefined;
  return (dayNumber(date) % (DAYS_PER_YEAR * 2)) / 7 || 32;
}

/**
 * The routine a villager most likely follows, using the game's lookup order.
 * Rain, hearts, marriage and story events can change it, so callers must say "usually".
 */
export function routineFor(
  schedule: EntryOf<"npc">["data"]["schedule"],
  date: GameDate,
): ScheduleStop[] | undefined {
  const season = SEASONS[date.season].toLowerCase();
  const dow = weekday(date.day);
  const keys = [
    `${season}_${date.day}`, String(date.day),
    `${season}_${dow}`, dow, season, `spring_${dow}`, "spring",
  ];
  let key: string | undefined = keys.find((k) => k in schedule);
  // Entries may point to another key; the bound guards against a loop.
  for (let hops = 0; key !== undefined && hops < 5; hops++) {
    const found: ScheduleStop[] | string | undefined = schedule[key];
    if (typeof found !== "string") return found;
    key = found;
  }
  return undefined;
}

/** Days a spouse still goes to work. The game keeps these in its code. */
const WORK_DAYS: Record<string, readonly string[]> = {
  Harvey: ["Tue", "Thu"],
  Maru: ["Tue", "Thu"],
  Penny: ["Tue", "Wed", "Fri"],
};
const DESERT_FESTIVAL = { season: 0, start: 15, end: 17 };

/**
 * Where the player's spouse goes, in the game's lookup order, or undefined on
 * days spent at home. Rain cancels outings but not work.
 */
export function spouseRoutineFor(
  npcId: string,
  schedule: EntryOf<"npc">["data"]["schedule"],
  date: GameDate,
  raining: boolean | null,
): ScheduleStop[] | undefined {
  const dow = weekday(date.day);
  const keys = [`marriage_${SEASONS[date.season].toLowerCase()}_${date.day}`];
  if (date.season === DESERT_FESTIVAL.season && date.day >= DESERT_FESTIVAL.start && date.day <= DESERT_FESTIVAL.end) {
    keys.unshift(`marriage_DesertFestival_${date.day - DESERT_FESTIVAL.start + 1}`, "marriage_DesertFestival");
  }
  if (WORK_DAYS[npcId]?.includes(dow)) keys.push("marriageJob");
  else if (!raining) keys.push(`marriage_${dow}`);
  const found = schedule[keys.find((key) => key in schedule) ?? ""];
  return typeof found === "string" ? undefined : found;
}

/**
 * How many times a crop planted today can still be harvested, counting any
 * following seasons it survives.
 */
export function harvestsLeft(
  crop: { seasons: Season[]; days: number; regrow?: number },
  date: GameDate,
): number {
  if (!crop.seasons.includes(date.season)) return 0;
  let daysLeft = DAYS_PER_SEASON - date.day;
  for (let next = date.season + 1; next < 4 && crop.seasons.includes(next as Season); next++) {
    daysLeft += DAYS_PER_SEASON;
  }
  if (daysLeft < crop.days) return 0;
  return crop.regrow ? 1 + Math.floor((daysLeft - crop.days) / crop.regrow) : 1;
}
