/** NotificationService: decides what today is worth telling. Pure functions. */
import type { Settings } from "./api.ts";
import { addDays, DAYS_PER_SEASON, formatTime, hasBirthday, isEventDay, queenOfSauceWeek, SEASONS, weekday } from "./calendar.ts";
import type { EntryOf, GameDate } from "./types.ts";

/** In order of importance; notices are sorted by this. */
const CATEGORIES = ["birthday", "festival", "seasonal", "reminder"] as const;
export type NoticeCategory = (typeof CATEGORIES)[number];

export interface Notice {
  /** Unique per in-game day, so a dismissed notice stays dismissed. */
  id: string;
  category: NoticeCategory;
  title: string;
  detail: string;
  entry?: EntryOf<"npc"> | EntryOf<"event"> | EntryOf<"recipe">;
}

export interface CalendarData {
  npcs: EntryOf<"npc">[];
  events: EntryOf<"event">[];
  /** Recipes taught on TV. */
  tvRecipes: EntryOf<"recipe">[];
}

const withArticle = (name: string) => (/^(Spirit's Eve|SquidFest)$/.test(name) ? name : `the ${name}`);

export function noticesFor(date: GameDate, data: CalendarData, settings: Settings): Notice[] {
  const enabled: Record<NoticeCategory, boolean> = {
    birthday: settings.notifyBirthdays,
    festival: settings.notifyFestivals,
    seasonal: settings.notifySeasonal,
    reminder: settings.notifyReminders,
  };
  const notices: Notice[] = [];
  const add = (category: NoticeCategory, key: string, notice: Omit<Notice, "id" | "category">) => {
    if (enabled[category]) {
      notices.push({ id: `${date.year}-${date.season}-${date.day}:${key}`, category, ...notice });
    }
  };

  for (const npc of data.npcs) {
    if (hasBirthday(npc, date)) {
      add("birthday", npc.id, {
        title: `Today is ${npc.name}'s birthday!`,
        detail: "A birthday gift counts for 8 times the usual friendship.",
        entry: npc,
      });
    }
  }

  for (const event of data.events) {
    if (!isEventDay(event, date)) continue;
    const { opens, closes, place, category, end } = event.data;
    const hours = opens !== undefined && closes !== undefined ? `${formatTime(opens)} – ${formatTime(closes)}` : "";
    add(category, event.id, {
      title: category === "festival" ? `Today is ${withArticle(event.name)}!` : event.name,
      detail: [place, hours, end === date.day && event.data.start !== end ? "Last day" : ""].filter(Boolean).join(" · ")
        || event.description,
      entry: event,
    });
  }

  const daysLeft = DAYS_PER_SEASON - date.day;
  if (daysLeft <= 2) {
    const next = SEASONS[(date.season + 1) % 4];
    add("reminder", "season-end", {
      title: daysLeft === 0 ? `Last day of ${SEASONS[date.season]}` : `${next} starts in ${daysLeft + 1} days`,
      detail: date.season === 3
        ? "Clear space and plan your spring crops."
        : `Harvest now: crops that do not grow in ${next} die overnight.`,
    });
  }

  const tomorrow = addDays(date, 1);
  for (const event of data.events) {
    if (event.data.category === "festival" && isEventDay(event, tomorrow) && !isEventDay(event, date)) {
      add("reminder", `tomorrow:${event.id}`, {
        title: `Tomorrow: ${event.name}`,
        detail: event.data.tips[0] ?? event.description,
        entry: event,
      });
    }
  }
  for (const npc of data.npcs) {
    if (hasBirthday(npc, tomorrow)) {
      add("reminder", `tomorrow:${npc.id}`, {
        title: `Tomorrow is ${npc.name}'s birthday`,
        detail: `Loves ${npc.data.loves.slice(0, 3).map((gift) => gift.name).join(", ")}.`,
        entry: npc,
      });
    }
  }

  const week = queenOfSauceWeek(date);
  const recipe = week === undefined ? undefined : data.tvRecipes.find((r) => r.data.recipe?.tvWeek === week);
  if (recipe) {
    add("reminder", "queen-of-sauce", {
      title: `On TV: ${recipe.name}`,
      detail: "Watch The Queen of Sauce today to learn this recipe.",
      entry: recipe,
    });
  }
  const dow = weekday(date.day);
  if (dow === "Fri" || dow === "Sun") {
    add("reminder", "traveling-cart", {
      title: "The Traveling Cart is in town",
      detail: "Cindersap Forest, north of the pond, until 8 pm.",
    });
  }

  return notices.sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
}

export interface UpcomingDay {
  date: GameDate;
  inDays: number;
  entries: (EntryOf<"npc"> | EntryOf<"event">)[];
}

/** Birthdays and events in the coming days. Multi-day events show on their first day. */
export function upcoming(date: GameDate, data: CalendarData, days = 7): UpcomingDay[] {
  const out: UpcomingDay[] = [];
  for (let inDays = 1; inDays <= days; inDays++) {
    const day = addDays(date, inDays);
    const entries = [
      ...data.events.filter((e) => e.data.season === day.season && e.data.start === day.day),
      ...data.npcs.filter((npc) => hasBirthday(npc, day)),
    ];
    if (entries.length > 0) out.push({ date: day, inDays, entries });
  }
  return out;
}
