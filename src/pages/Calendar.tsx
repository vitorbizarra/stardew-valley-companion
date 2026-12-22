import { useState } from "react";
import { EntryRow } from "../components/EntryRow.tsx";
import { Choice, PageTitle, Panel, Sprite } from "../components/ui.tsx";
import { t } from "../i18n/index.ts";
import { DAYS_PER_SEASON, formatDay, hasBirthday, isEventDay, SEASONS, WEEKDAYS } from "../lib/calendar.ts";
import { useCompanion } from "../lib/store.tsx";
import type { GameDate, Season } from "../lib/types.ts";

export function CalendarPage() {
  const { date, calendar } = useCompanion();
  const [season, setSeason] = useState<Season>(date?.season ?? 0);
  const [selected, setSelected] = useState(date?.day ?? 1);
  // Before a date is known, show characters who arrive in later years too.
  const year = date?.year ?? 99;
  const on = (day: number) => {
    const at: GameDate = { year, season, day };
    return [
      ...calendar.npcs.filter((npc) => hasBirthday(npc, at)),
      ...calendar.events.filter((event) => isEventDay(event, at)),
    ];
  };
  const chosen = on(selected);
  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("Calendar")}</PageTitle>
      <Choice<Season>
        label={t("Season")} value={season} onChange={setSeason}
        options={SEASONS.map((label, i) => ({ value: i as Season, label: t(label) }))}
      />
      <div>
        <div aria-hidden="true" className="grid grid-cols-7 text-center font-pixel text-[0.85em]">
          {WEEKDAYS.map((day) => <span key={day}>{t(day)}</span>)}
        </div>
        <div className="grid grid-cols-7 border-t-3 border-l-3 border-wood">
          {Array.from({ length: DAYS_PER_SEASON }, (_, i) => i + 1).map((day) => {
            const entries = on(day);
            const today = date?.season === season && date.day === day;
            return (
              <button
                key={day} aria-pressed={day === selected} onClick={() => setSelected(day)}
                aria-label={`${formatDay({ season, day })}${today ? `, ${t("today")}` : ""}${entries.length ? `: ${entries.map((e) => e.name).join(", ")}` : ""}`}
                className={`relative flex h-14 items-end justify-center border-r-3 border-b-3 border-wood pb-0.5
                  ${today ? "bg-straw" : "bg-[#fff6da]"} ${day === selected ? "shadow-[inset_0_0_0_3px_var(--color-leaf)]" : ""}`}
              >
                <span className="absolute top-0 left-1 text-[0.8em]">{day}</span>
                {entries.slice(0, 2).map((entry) => <Sprite key={entry.id} id={entry.id} size={entries.length > 1 ? 22 : 32} />)}
              </button>
            );
          })}
        </div>
      </div>
      <Panel title={formatDay({ season, day: selected })}>
        {chosen.length === 0 ? <p>{t("No birthdays or events.")}</p> : (
          <ul>{chosen.map((entry) => <EntryRow key={entry.id} entry={entry} />)}</ul>
        )}
      </Panel>
    </div>
  );
}
