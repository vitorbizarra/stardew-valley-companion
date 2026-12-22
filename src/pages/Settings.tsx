import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { DateEditor } from "../components/DateEditor.tsx";
import { Check, Choice, PageTitle, Panel } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import type { SaveSlot, Settings } from "../lib/api.ts";
import { formatDay } from "../lib/calendar.ts";
import { useCompanion } from "../lib/store.tsx";

export function SettingsPage() {
  const { settings, updateSettings } = useCompanion();
  const toggle = (key: "notifyBirthdays" | "notifyFestivals" | "notifySeasonal" | "notifyReminders", label: string) => (
    <Check label={label} checked={settings[key]} onChange={(on) => void updateSettings({ [key]: on })} />
  );
  return (
    <div className="flex flex-col gap-3">
      <PageTitle>Settings</PageTitle>
      <DateSettings />
      <ShortcutSettings />
      <Panel title="Notices">
        {toggle("notifyBirthdays", "Birthdays")}
        {toggle("notifyFestivals", "Festivals and events")}
        {toggle("notifySeasonal", "Seasonal foraging")}
        {toggle("notifyReminders", "Reminders: tomorrow, TV recipes, Traveling Cart")}
      </Panel>
      <Panel title="Appearance">
        <label className="flex items-center gap-2">
          Opacity
          <input
            type="range" min={0.4} max={1} step={0.05} className="flex-1 accent-leaf" value={settings.opacity}
            onChange={(e) => void updateSettings({ opacity: e.target.valueAsNumber })}
          />
          <span className="w-12 text-right">{Math.round(settings.opacity * 100)}%</span>
        </label>
        <Check label="Plain, easier to read font" checked={settings.readableFont} onChange={(on) => void updateSettings({ readableFont: on })} />
      </Panel>
      <GameSettings />
    </div>
  );
}

function DateSettings() {
  const { settings, updateSettings, game, reportError } = useCompanion();
  const [saves, setSaves] = useState<SaveSlot[]>([]);
  useEffect(() => {
    api.listSaves().then(setSaves, reportError);
  }, [game, reportError]);
  return (
    <Panel title="Game date">
      <Choice<Settings["sourceMode"]>
        label="Date source" value={settings.sourceMode} onChange={(sourceMode) => void updateSettings({ sourceMode })}
        options={[{ value: "auto", label: "Follow my game" }, { value: "manual", label: "Set by hand" }]}
      />
      {settings.sourceMode === "manual" ? <div className="mt-2"><DateEditor /></div> : (
        <>
          <label className="mt-2 block">
            Farm
            <select
              className="field" value={settings.saveSlot ?? ""}
              onChange={(e) => void updateSettings({ saveSlot: e.target.value || null })}
            >
              <option value="">Most recently saved</option>
              {saves.map((save) => (
                <option key={save.id} value={save.id}>
                  {save.farm ?? save.id} ({save.farmer ?? "unknown farmer"}{save.date ? `, ${formatDay(save.date)}, year ${save.date.year}` : ""})
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 text-[0.9em] text-ink-soft">
            The game saves each night, so the date is right as soon as you wake up. If you
            join someone else's farm, set the date by hand.
          </p>
        </>
      )}
    </Panel>
  );
}

function ShortcutSettings() {
  const { settings, updateSettings, reportError } = useCompanion();
  const [errors, setErrors] = useState<string[]>([]);
  const refresh = () => api.shortcutErrors().then(setErrors, reportError);
  useEffect(() => void api.shortcutErrors().then(setErrors, reportError), [reportError]);
  const save = (change: Partial<Settings>) => void updateSettings(change).then(refresh);
  return (
    <Panel title="Shortcuts">
      <ShortcutField label="Show or hide" value={settings.toggleShortcut} other={settings.clickThroughShortcut} onChange={(toggleShortcut) => save({ toggleShortcut })} />
      <ShortcutField label="Let clicks through" value={settings.clickThroughShortcut} other={settings.toggleShortcut} onChange={(clickThroughShortcut) => save({ clickThroughShortcut })} />
      <p className="mt-1 text-[0.9em] text-ink-soft">These work everywhere, so other programs stop receiving them. Ctrl+K searches inside the journal.</p>
      {errors.map((error) => <p key={error} role="alert" className="text-berry">Not available: {error}</p>)}
    </Panel>
  );
}

const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph"]);

function ShortcutField({ label, value, other, onChange }: {
  label: string; value: string; other: string; onChange: (keys: string) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [hint, setHint] = useState("");
  const onKeyDown = (event: KeyboardEvent) => {
    if (!recording) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") return setRecording(false);
    if (MODIFIER_KEYS.has(event.key)) return;
    const modifiers = [event.ctrlKey && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift"].filter(Boolean);
    const isFunctionKey = /^F\d+$/.test(event.key);
    if (!isFunctionKey && !event.ctrlKey && !event.altKey) return setHint("Include Ctrl or Alt.");
    const keys = [...modifiers, event.code.replace(/^(Key|Digit)/, "")].join("+");
    if (keys === other) return setHint("Already used by the other shortcut.");
    setHint("");
    setRecording(false);
    if (keys !== value) onChange(keys);
  };
  return (
    <div className="flex items-center justify-between gap-2 py-0.5">
      <span>{label}{hint && <span className="block text-[0.9em] text-berry">{hint}</span>}</span>
      <button
        className={`btn shrink-0 text-[0.85em] ${recording ? "btn-on" : ""}`} aria-label={`${label}: ${value}. Change`}
        onClick={() => { setHint(""); setRecording(true); }} onKeyDown={onKeyDown} onBlur={() => setRecording(false)}
      >
        {recording ? "Press keys…" : value}
      </button>
    </div>
  );
}

function GameSettings() {
  const { knowledge, importing, importGame, settings, updateSettings, refreshKnowledge } = useCompanion();
  const [path, setPath] = useState(settings.gamePath ?? "");
  if (!knowledge) return null;
  return (
    <Panel title="Game art and texts">
      <p>
        {knowledge.source === "game"
          ? `Using data from your copy of Stardew Valley ${knowledge.gameVersion ?? ""}.`
          : "Using the built-in data, without portraits, sprites or item descriptions."}
      </p>
      <p className="text-[0.9em] text-ink-soft">
        {knowledge.gamePath ? `Found at ${knowledge.gamePath}` : "Stardew Valley was not found. Enter its folder below."}
      </p>
      <form
        className="mt-2 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void updateSettings({ gamePath: path.trim() || null }).then(refreshKnowledge);
        }}
      >
        <input className="field" aria-label="Game folder" placeholder="Game folder (blank: find it for me)" value={path} onChange={(e) => setPath(e.target.value)} />
        <button className="btn">Save</button>
      </form>
      <button className="btn btn-primary mt-2" disabled={importing || !knowledge.gamePath} onClick={() => void importGame()}>
        {importing ? "Importing…" : "Import from game"}
      </button>
    </Panel>
  );
}
