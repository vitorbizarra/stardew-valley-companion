import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { DateEditor } from "../components/DateEditor.tsx";
import { Check, Choice, PageTitle, Panel } from "../components/ui.tsx";
import { LANGUAGES, t, tData } from "../i18n/index.ts";
import type { Language, Message } from "../i18n/index.ts";
import { api } from "../lib/api.ts";
import type { SaveSlot, Settings } from "../lib/api.ts";
import { formatDay } from "../lib/calendar.ts";
import { useCompanion } from "../lib/store.tsx";

export function SettingsPage() {
  const { settings, updateSettings } = useCompanion();
  const toggle = (key: "notifyBirthdays" | "notifyFestivals" | "notifySeasonal" | "notifyReminders", label: Message) => (
    <Check label={t(label)} checked={settings[key]} onChange={(on) => void updateSettings({ [key]: on })} />
  );
  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("Settings")}</PageTitle>
      <Panel title={t("Language")}>
        <Choice<Language>
          label={t("Language")} value={settings.language} onChange={(language) => void updateSettings({ language })}
          options={[...LANGUAGES]}
        />
        <p className="mt-2 text-[0.9em] text-ink-soft">{t("Names and descriptions come from your copy of the game.")}</p>
      </Panel>
      <DateSettings />
      <ShortcutSettings />
      <Panel title={t("Notices")}>
        {toggle("notifyBirthdays", "Birthdays")}
        {toggle("notifyFestivals", "Festivals and events")}
        {toggle("notifySeasonal", "Seasonal foraging")}
        {toggle("notifyReminders", "Reminders: tomorrow, TV recipes, Traveling Cart")}
      </Panel>
      <Panel title={t("Appearance")}>
        <label className="flex items-center gap-2">
          {t("Opacity")}
          <input
            type="range" min={0.4} max={1} step={0.05} className="flex-1 accent-leaf" value={settings.opacity}
            onChange={(e) => void updateSettings({ opacity: e.target.valueAsNumber })}
          />
          <span className="w-12 text-right">{Math.round(settings.opacity * 100)}%</span>
        </label>
        <Check label={t("Plain, easier to read font")} checked={settings.readableFont} onChange={(on) => void updateSettings({ readableFont: on })} />
      </Panel>
      <GameSettings />
      <UpdateSettings />
    </div>
  );
}

function saveLabel(save: SaveSlot): string {
  const farm = save.farm ?? save.id;
  const farmer = save.farmer ?? t("unknown farmer");
  return save.date
    ? t("{farm} ({farmer}, {day}, year {year})", { farm, farmer, day: formatDay(save.date), year: save.date.year })
    : t("{farm} ({farmer})", { farm, farmer });
}

function DateSettings() {
  const { settings, updateSettings, game, calendar, reportError } = useCompanion();
  const [saves, setSaves] = useState<SaveSlot[]>([]);
  useEffect(() => {
    api.listSaves().then(setSaves, reportError);
  }, [game, reportError]);
  return (
    <Panel title={t("Game date")}>
      <Choice<Settings["sourceMode"]>
        label={t("Date source")} value={settings.sourceMode} onChange={(sourceMode) => void updateSettings({ sourceMode })}
        options={[{ value: "auto", label: t("Follow my game") }, { value: "manual", label: t("Set by hand") }]}
      />
      {settings.sourceMode === "manual" ? (
        <div className="mt-2 flex flex-col gap-2">
          <DateEditor />
          <label className="block">
            {t("Lives with you")}
            <select
              className="field" value={settings.spouse ?? ""}
              onChange={(e) => void updateSettings({ spouse: e.target.value || null })}
            >
              <option value="">{t("Nobody")}</option>
              {calendar.npcs.filter((npc) => npc.data.romance || npc.id === "npc:Krobus").map((npc) => (
                <option key={npc.id} value={npc.id.slice("npc:".length)}>{npc.name}</option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <>
          <label className="mt-2 block">
            {t("Farm")}
            <select
              className="field" value={settings.saveSlot ?? ""}
              onChange={(e) => void updateSettings({ saveSlot: e.target.value || null })}
            >
              <option value="">{t("Most recently saved")}</option>
              {saves.map((save) => (
                <option key={save.id} value={save.id}>
                  {saveLabel(save)}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 text-[0.9em] text-ink-soft">
            {t("The game saves each night, so the date is right as soon as you wake up. If you join someone else's farm, set the date by hand.")}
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
    <Panel title={t("Shortcuts")}>
      <ShortcutField label={t("Show or hide")} value={settings.toggleShortcut} other={settings.clickThroughShortcut} onChange={(toggleShortcut) => save({ toggleShortcut })} />
      <ShortcutField label={t("Let clicks through")} value={settings.clickThroughShortcut} other={settings.toggleShortcut} onChange={(clickThroughShortcut) => save({ clickThroughShortcut })} />
      <p className="mt-1 text-[0.9em] text-ink-soft">{t("These work everywhere, so other programs stop receiving them. Ctrl+K searches inside the journal.")}</p>
      {errors.map((error) => <p key={error} role="alert" className="text-berry">{t("Not available: {error}", { error: tData(error) })}</p>)}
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
    if (!isFunctionKey && !event.ctrlKey && !event.altKey) return setHint(t("Include Ctrl or Alt."));
    const keys = [...modifiers, event.code.replace(/^(Key|Digit)/, "")].join("+");
    if (keys === other) return setHint(t("Already used by the other shortcut."));
    setHint("");
    setRecording(false);
    if (keys !== value) onChange(keys);
  };
  return (
    <div className="flex items-center justify-between gap-2 py-0.5">
      <span>{label}{hint && <span className="block text-[0.9em] text-berry">{hint}</span>}</span>
      <button
        className={`btn shrink-0 text-[0.85em] ${recording ? "btn-on" : ""}`} aria-label={t("{label}: {keys}. Change", { label, keys: value })}
        onClick={() => { setHint(""); setRecording(true); }} onKeyDown={onKeyDown} onBlur={() => setRecording(false)}
      >
        {recording ? t("Press keys…") : value}
      </button>
    </div>
  );
}

function GameSettings() {
  const { knowledge, importing, importGame, settings, updateSettings, refreshKnowledge } = useCompanion();
  const [path, setPath] = useState(settings.gamePath ?? "");
  if (!knowledge) return null;
  return (
    <Panel title={t("Game art and texts")}>
      <p>
        {knowledge.source === "game"
          ? t("Using data from your copy of Stardew Valley {version}.", { version: knowledge.gameVersion ?? "" })
          : t("Using the built-in data, without portraits, sprites or item descriptions.")}
      </p>
      <p className="text-[0.9em] text-ink-soft">
        {knowledge.gamePath ? t("Found at {path}", { path: knowledge.gamePath }) : t("Stardew Valley was not found. Enter its folder below.")}
      </p>
      <form
        className="mt-2 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void updateSettings({ gamePath: path.trim() || null }).then(refreshKnowledge);
        }}
      >
        <input className="field" aria-label={t("Game folder")} placeholder={t("Game folder (blank: find it for me)")} value={path} onChange={(e) => setPath(e.target.value)} />
        <button className="btn">{t("Save")}</button>
      </form>
      <button className="btn btn-primary mt-2" disabled={importing || !knowledge.gamePath} onClick={() => void importGame()}>
        {t(importing ? "Importing…" : "Import from game")}
      </button>
    </Panel>
  );
}

function UpdateSettings() {
  const { settings, updateSettings, update, checkUpdate, reportError } = useCompanion();
  const [version, setVersion] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "latest" | "failed">("idle");
  useEffect(() => void getVersion().then(setVersion, reportError), [reportError]);
  const check = () => {
    setState("checking");
    checkUpdate().then((found) => setState(found ? "idle" : "latest"), () => setState("failed"));
  };
  return (
    <Panel title={t("App updates")}>
      <p>{t("You have version {version}.", { version })}</p>
      <Check label={t("Look for new versions")} checked={settings.checkUpdates} onChange={(checkUpdates) => void updateSettings({ checkUpdates })} />
      <p className="text-[0.9em] text-ink-soft">{t("Asks GitHub when the app opens and once a day. This is the only use of the internet.")}</p>
      <button className="btn mt-2" disabled={state === "checking"} onClick={check}>{t(state === "checking" ? "Checking…" : "Check now")}</button>
      <p role="status" className="mt-1">
        {update ? t("Version {version} is available", { version: update.version })
          : state === "latest" ? t("This is the latest version.")
          : state === "failed" ? t("Could not check. Are you online?") : null}
      </p>
    </Panel>
  );
}
