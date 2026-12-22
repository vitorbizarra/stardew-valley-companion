import { useState } from "react";
import { DateEditor } from "../components/DateEditor.tsx";
import { EntryRow } from "../components/EntryRow.tsx";
import { Icon } from "../components/Icon.tsx";
import type { IconName } from "../components/Icon.tsx";
import { Panel, RefList, Slot } from "../components/ui.tsx";
import { addDays, formatDay, SEASONS, weekday } from "../lib/calendar.ts";
import { upcoming } from "../lib/notices.ts";
import type { Notice, NoticeCategory } from "../lib/notices.ts";
import { useCompanion, useEntriesById } from "../lib/store.tsx";

const SOURCE_NOTES = {
  save: "From your latest save",
  manual: "Set by hand",
};
const SEASON_NOTES = [
  "Rain is common. Strawberries, cauliflower and potatoes pay well.",
  "Hot and bright. Blueberries, melons and starfruit pay well.",
  "The richest foraging season. Cranberries and pumpkins pay well.",
  "Nothing grows outdoors. Mine, fish, and upgrade your tools.",
];
const NOTICE_ICONS: Record<NoticeCategory, IconName> = {
  birthday: "gift", festival: "star", seasonal: "crop", reminder: "book",
};

export function Home() {
  const { game, date, notices, calendar, documents, setManualDate, importing } = useCompanion();
  const [editing, setEditing] = useState(false);
  const snapshot = game.snapshot;

  if (!snapshot || !date) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-[1.4em]">What day is it on your farm?</h1>
        <p>No save was found on this computer. Set the date here; it can also follow your save later.</p>
        <DateEditor />
      </div>
    );
  }

  const main = notices.filter((n) => n.category === "birthday" || n.category === "festival");
  const minor = notices.filter((n) => n.category === "seasonal" || n.category === "reminder");
  const days = upcoming(date, calendar);

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <div>
          <h1 className="text-[2em]">{formatDay(date)}</h1>
          <p>
            {weekday(date.day)} · Year {date.year}
            {snapshot.farm && ` · ${snapshot.farm} Farm`}
          </p>
          <p className="text-[0.9em] text-ink-soft">{SOURCE_NOTES[snapshot.source]}</p>
        </div>
        <div className="flex gap-1">
          {snapshot.source === "manual" && (
            <button className="btn btn-primary text-[0.85em]" onClick={() => void setManualDate(addDays(date, 1))}>Next day</button>
          )}
          <button className="btn text-[0.85em]" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            {editing ? "Cancel" : "Change date"}
          </button>
        </div>
      </section>
      {editing && <Panel><DateEditor onSaved={() => setEditing(false)} /></Panel>}
      {game.warning && <p className="text-berry">Could not follow the game: {game.warning}</p>}
      {importing && <p role="status">Copying portraits and descriptions from your game…</p>}

      {main.map((notice) => <NoticeCard key={notice.id} notice={notice} />)}
      {main.length === 0 && <p>No birthdays or festivals to tell you about today.</p>}

      <Panel title="Today">
        <ul className="flex flex-col gap-2">
          {minor.map((notice) => <MinorNotice key={notice.id} notice={notice} />)}
          <li className="flex gap-2"><Icon name="crop" size={32} /><span>{SEASONS[date.season]}: {SEASON_NOTES[date.season]}</span></li>
        </ul>
      </Panel>

      <Panel title="Next 7 days">
        {days.length === 0 ? <p>A quiet week.</p> : (
          <ul>
            {days.flatMap((day) => day.entries.map((entry) => (
              <EntryRow
                key={`${day.inDays}-${entry.id}`} entry={entry}
                detail={`${entry.kind === "npc" ? "Birthday" : "Event"} · ${weekday(day.date.day)}, ${formatDay(day.date)}`}
                aside={<span className="shrink-0">{day.inDays === 1 ? "tomorrow" : `in ${day.inDays} days`}</span>}
              />
            )))}
          </ul>
        )}
      </Panel>

      {documents.pins.length > 0 && <Pins ids={documents.pins} />}
      <Objectives />
    </div>
  );
}

function NoticeCard({ notice }: { notice: Notice }) {
  const { openEntry, dismissNotice } = useCompanion();
  const { entry } = notice;
  return (
    <article className="notice-in panel flex gap-3 bg-[#ffe08a] p-3">
      {entry && <Slot id={entry.id} kind={entry.kind} size={64} />}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="text-[1.2em]">{notice.title}</h2>
        <p>{notice.detail}</p>
        {entry?.kind === "npc" && (
          <div>
            <h3>Favorite gifts</h3>
            <RefList refs={entry.data.loves} limit={6} />
          </div>
        )}
        {entry?.kind === "event" && (
          <ul className="list-inside list-['-_']">{entry.data.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
        )}
        <div className="flex flex-wrap gap-1">
          {entry && (
            <button className="btn btn-primary text-[0.85em]" onClick={() => openEntry(entry.id)}>
              {entry.kind === "npc" ? "Open profile" : "Open details"}
            </button>
          )}
          <button className="btn text-[0.85em]" onClick={() => dismissNotice(notice.id)}>Dismiss</button>
        </div>
      </div>
    </article>
  );
}

function MinorNotice({ notice }: { notice: Notice }) {
  const { openEntry, dismissNotice } = useCompanion();
  return (
    <li className="flex items-start gap-2">
      <Icon name={NOTICE_ICONS[notice.category]} size={32} />
      <span className="min-w-0 flex-1">
        {notice.entry
          ? <button className="link" onClick={() => openEntry(notice.entry!.id)}>{notice.title}</button>
          : <span>{notice.title}</span>}
        <span className="block text-[0.9em] text-ink-soft">{notice.detail}</span>
      </span>
      <button aria-label={`Dismiss: ${notice.title}`} title="Dismiss" onClick={() => dismissNotice(notice.id)}>
        <Icon name="close" size={24} />
      </button>
    </li>
  );
}

function Pins({ ids }: { ids: string[] }) {
  const entries = useEntriesById(ids);
  if (!entries?.length) return null;
  return (
    <Panel title="Pinned">
      <ul>{entries.map((entry) => <EntryRow key={entry.id} entry={entry} />)}</ul>
    </Panel>
  );
}

function Objectives() {
  const { documents, updateDocument } = useCompanion();
  const [text, setText] = useState("");
  return (
    <Panel title="To do">
      <ul>
        {documents.objectives.map((goal) => (
          <li key={goal.id} className="flex items-center gap-2 py-0.5">
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <input
                type="checkbox" className="check size-5 shrink-0 accent-leaf" checked={goal.done}
                onChange={() => updateDocument("objectives", (all) =>
                  all.map((o) => (o.id === goal.id ? { ...o, done: !o.done } : o)))}
              />
              <span className={goal.done ? "text-ink-soft line-through" : ""}>{goal.text}</span>
            </label>
            <button
              aria-label={`Remove: ${goal.text}`} title="Remove"
              onClick={() => updateDocument("objectives", (all) => all.filter((o) => o.id !== goal.id))}
            >
              <Icon name="close" size={24} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-1 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const goal = text.trim();
          if (!goal) return;
          updateDocument("objectives", (all) => [...all, { id: crypto.randomUUID(), text: goal, done: false }]);
          setText("");
        }}
      >
        <input className="field" aria-label="New goal" placeholder="Upgrade the watering can" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn">Add</button>
      </form>
    </Panel>
  );
}
