/** App-wide state: game date, settings, player documents and navigation. */
import { listen } from "@tauri-apps/api/event";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { currentLanguage, setLanguage, t, tData } from "../i18n/index.ts";
import { assetsFor } from "../import/assets.ts";
import { UI_SPRITES } from "../import/icons.ts";
import { MAP_SPRITES } from "../import/maps.ts";
import { transform } from "../import/transform.ts";
import { api } from "./api.ts";
import type { AvailableUpdate, GameState, KnowledgeStatus, PlayerDocuments, Settings } from "./api.ts";
import { bundleItemIds, farmBundles } from "./bundles.ts";
import { noticesFor } from "./notices.ts";
import type { CalendarData, Notice } from "./notices.ts";
import type { Entry, EntryOf, GameDate, Kind } from "./types.ts";

export type Page =
  | "home" | "wiki" | "map" | "characters" | "calendar" | "fishing" | "farming" | "community" | "settings";
export interface Route {
  page: Page;
  /** When set, this entry is shown on top of the page. */
  entryId?: string;
  /** The location the map page points at. */
  targetId?: string;
}

const EMPTY_DOCUMENTS: PlayerDocuments = { pins: [], dismissedNotices: [], bundleProgress: [], objectives: [] };
/** Old in-game days never come back often enough to matter. */
const MAX_DISMISSED = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

interface Companion {
  game: GameState;
  date: GameDate | null;
  settings: Settings;
  updateSettings: (change: Partial<Settings>) => Promise<void>;
  setManualDate: (date: GameDate) => Promise<void>;
  documents: PlayerDocuments;
  updateDocument: <K extends keyof PlayerDocuments>(
    key: K, change: (value: PlayerDocuments[K]) => PlayerDocuments[K],
  ) => void;
  togglePin: (id: string) => void;
  notices: Notice[];
  dismissNotice: (id: string) => void;
  calendar: CalendarData;
  /** The bundles of the farm being followed, or null without a save. */
  farmBundles: EntryOf<"bundle">[] | null;
  knowledge: KnowledgeStatus | null;
  /** Whether the game's interface art was imported, by this version of the app. */
  gameArt: boolean;
  /** Grows after each import, so views reload their entries. */
  revision: number;
  importing: boolean;
  importGame: () => Promise<void>;
  refreshKnowledge: () => Promise<void>;
  /** A newer version of the app, once one is found. */
  update: AvailableUpdate | null;
  /** Resolves to whether there is a newer version; rejects when offline. */
  checkUpdate: () => Promise<boolean>;
  route: Route;
  canGoBack: boolean;
  goTo: (page: Page) => void;
  openEntry: (id: string) => void;
  showOnMap: (locationId: string) => void;
  goBack: () => void;
  error: string | null;
  reportError: (error: unknown) => void;
  clearError: () => void;
}

const CompanionContext = createContext<Companion | null>(null);

export function useCompanion(): Companion {
  const value = useContext(CompanionContext);
  if (!value) throw new Error("useCompanion must be used inside CompanionProvider");
  return value;
}

interface Boot {
  game: GameState;
  settings: Settings;
  documents: PlayerDocuments;
}

export function CompanionProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const load = async (): Promise<Boot> => {
      const [game, settings, pins, dismissedNotices, bundleProgress, objectives] = await Promise.all([
        api.gameState(), api.getSettings(), api.playerGet("pins"), api.playerGet("dismissedNotices"),
        api.playerGet("bundleProgress"), api.playerGet("objectives"),
      ]);
      return {
        game,
        settings,
        documents: {
          pins: pins ?? EMPTY_DOCUMENTS.pins,
          dismissedNotices: dismissedNotices ?? EMPTY_DOCUMENTS.dismissedNotices,
          bundleProgress: bundleProgress ?? EMPTY_DOCUMENTS.bundleProgress,
          objectives: objectives ?? EMPTY_DOCUMENTS.objectives,
        },
      };
    };
    load().then(setBoot, (error: unknown) => {
      // The settings, and the language with them, may be what failed to load.
      if (navigator.language.startsWith("pt")) setLanguage("pt-BR");
      setFailure(String(error));
    });
  }, []);

  if (failure) return <p className="parchment m-4 p-4" role="alert">{t("Could not open the journal: {error}", { error: failure })}</p>;
  if (!boot) return null;
  return <LoadedProvider boot={boot}>{children}</LoadedProvider>;
}

function LoadedProvider({ boot, children }: { boot: Boot; children: ReactNode }) {
  const [game, setGame] = useState(boot.game);
  const [settings, setSettings] = useState(boot.settings);
  const { language } = settings;
  setLanguage(language);
  const [documents, setDocuments] = useState(boot.documents);
  /** Lets two changes in the same tick build on each other. */
  const latestDocuments = useRef(boot.documents);
  const [knowledge, setKnowledge] = useState<KnowledgeStatus | null>(null);
  const [revision, setRevision] = useState(0);
  const [importing, setImporting] = useState(false);
  const [history, setHistory] = useState<Route[]>([{ page: "home" }]);
  const [error, setError] = useState<string | null>(null);
  const [calendar, setCalendar] = useState<CalendarData>({ npcs: [], events: [], tvRecipes: [] });

  const reportError = useCallback((e: unknown) => setError(tData(e instanceof Error ? e.message : String(e))), []);
  const clearError = useCallback(() => setError(null), []);

  useEffect(() => {
    const unlisten = listen<GameState>("game-state", (event) => setGame(event.payload));
    // Catch a change that happened between loading and listening.
    unlisten.then(() => api.gameState()).then(setGame).catch(reportError);
    return () => void unlisten.then((stop) => stop());
  }, [reportError]);

  useEffect(() => {
    let current = true;
    api.listEntries(["npc", "event", "recipe"]).then((entries) => {
      if (!current) return;
      setCalendar({
        npcs: entries.filter((e): e is EntryOf<"npc"> => e.kind === "npc"),
        events: entries.filter((e): e is EntryOf<"event"> => e.kind === "event"),
        tvRecipes: entries.filter((e): e is EntryOf<"recipe"> => e.kind === "recipe" && !!e.data.recipe?.tvWeek),
      });
    }, reportError);
    return () => { current = false; };
  }, [revision, reportError]);

  const savedBundles = game.snapshot?.bundles;
  const [ownBundles, setOwnBundles] = useState<EntryOf<"bundle">[] | null>(null);
  useEffect(() => {
    if (!savedBundles?.length) {
      setOwnBundles(null);
      return;
    }
    let current = true;
    api.getEntries(bundleItemIds(savedBundles)).then((items) => {
      if (current) setOwnBundles(farmBundles(savedBundles, items, language));
    }, reportError);
    return () => { current = false; };
  }, [savedBundles, revision, language, reportError]);

  const refreshKnowledge = useCallback(async () => {
    try {
      setKnowledge(await api.knowledgeStatus());
    } catch (e) {
      reportError(e);
    }
  }, [reportError]);

  const importRunning = useRef(false);
  const importGame = useCallback(async () => {
    if (importRunning.current) return;
    importRunning.current = true;
    setImporting(true);
    try {
      let wanted;
      do {
        ({ language: wanted } = await api.getSettings());
        const { assets, gameVersion } = await api.decodeGameAssets(assetsFor(wanted));
        await api.applyImport(transform(assets, wanted), { ...MAP_SPRITES, ...UI_SPRITES }, gameVersion, wanted);
        // The player may have picked another language in the meantime.
      } while ((await api.getSettings()).language !== wanted);
      entryCache.clear();
      setRevision((n) => n + 1);
      setKnowledge(await api.knowledgeStatus());
    } catch (e) {
      const error = tData(e instanceof Error ? e.message : String(e));
      reportError(t("Could not import from the game. The previous data is still in use. {error}", { error }));
    } finally {
      importRunning.current = false;
      setImporting(false);
    }
  }, [reportError]);

  // Import art and descriptions once per start when the installed game has
  // something new. After a failure, the player retries from Settings.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api.knowledgeStatus().then(async (status) => {
      setKnowledge(status);
      if (status.importAvailable) await importGame();
    }).catch(reportError);
  }, [importGame, reportError]);

  const updateSettings = useCallback(async (change: Partial<Settings>) => {
    try {
      const next = { ...(await api.getSettings()), ...change };
      await api.saveSettings(next);
      setSettings(next);
      if (change.language) {
        // Without the game, the bundled data has already changed language.
        entryCache.clear();
        setRevision((n) => n + 1);
        const status = await api.knowledgeStatus();
        setKnowledge(status);
        if (status.importAvailable) await importGame();
      }
    } catch (e) {
      reportError(e);
    }
  }, [importGame, reportError]);

  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const checkUpdate = useCallback(async () => {
    const found = await api.checkUpdate();
    setUpdate(found);
    return found !== null;
  }, []);
  const { checkUpdates } = settings;
  useEffect(() => {
    if (!checkUpdates) return;
    // Being offline is normal, so only a check made by hand reports failures.
    const check = () => void checkUpdate().catch(console.warn);
    check();
    const timer = setInterval(check, DAY_MS);
    return () => clearInterval(timer);
  }, [checkUpdates, checkUpdate]);

  const setManualDate = useCallback(async (date: GameDate) => {
    try {
      await api.setManualDate(date);
      // This also switches the date source to manual.
      setSettings(await api.getSettings());
    } catch (e) {
      reportError(e);
    }
  }, [reportError]);

  const updateDocument = useCallback<Companion["updateDocument"]>((key, change) => {
    const value = change(latestDocuments.current[key]);
    latestDocuments.current = { ...latestDocuments.current, [key]: value };
    setDocuments(latestDocuments.current);
    api.playerSet(key, value).catch(reportError);
  }, [reportError]);

  const togglePin = useCallback((id: string) => {
    updateDocument("pins", (pins) => (pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id]));
  }, [updateDocument]);

  const dismissNotice = useCallback((id: string) => {
    updateDocument("dismissedNotices", (ids) => [...ids.filter((i) => i !== id), id].slice(-MAX_DISMISSED));
  }, [updateDocument]);

  const gameArt = knowledge?.source === "game" && knowledge.artCurrent;
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const date = game.snapshot?.date ?? null;
  const notices = useMemo(
    () => (date ? noticesFor(date, calendar, settings) : []).filter((n) => !documents.dismissedNotices.includes(n.id)),
    [date, calendar, settings, documents.dismissedNotices],
  );

  const goTo = useCallback((page: Page) => setHistory([{ page }]), []);
  const openEntry = useCallback((entryId: string) => {
    setHistory((routes) => {
      const top = routes.at(-1)!;
      return top.entryId === entryId ? routes : [...routes, { page: top.page, entryId }].slice(-50);
    });
  }, []);
  const showOnMap = useCallback((targetId: string) => {
    setHistory((routes) => [...routes, { page: "map" as const, targetId }].slice(-50));
  }, []);
  const goBack = useCallback(() => setHistory((routes) => (routes.length > 1 ? routes.slice(0, -1) : routes)), []);

  return (
    <CompanionContext
      value={{
        game, date, settings, updateSettings, setManualDate, documents, updateDocument, togglePin, notices, dismissNotice,
        calendar, farmBundles: ownBundles, knowledge, gameArt, revision, importing, importGame, refreshKnowledge,
        update, checkUpdate,
        route: history.at(-1)!, canGoBack: history.length > 1, goTo, openEntry, showOnMap, goBack,
        error, reportError, clearError,
      }}
    >
      {children}
    </CompanionContext>
  );
}

const entryCache = new Map<string, Promise<Entry[]>>();

/** All entries of the given kinds, or null while loading. Cached until the next import. */
export function useEntries<K extends Kind>(...kinds: K[]): EntryOf<K>[] | null {
  const { revision, reportError } = useCompanion();
  const [entries, setEntries] = useState<EntryOf<K>[] | null>(null);
  const key = kinds.join(",");
  useEffect(() => {
    let current = true;
    let request = entryCache.get(key);
    if (!request) {
      request = api.listEntries(key.split(",") as Kind[]);
      entryCache.set(key, request);
    }
    request.then(
      (loaded) => {
        if (!current) return;
        // SQLite sorts accented letters after "z".
        const sorted = currentLanguage() === "en" ? loaded : loaded.toSorted((a, b) => a.name.localeCompare(b.name, currentLanguage()));
        setEntries(sorted as unknown as EntryOf<K>[]);
      },
      (error: unknown) => {
        entryCache.delete(key);
        if (current) reportError(error);
      },
    );
    return () => { current = false; };
  }, [key, revision, reportError]);
  return entries;
}

/** The followed farm's bundles, or the standard ones; null while loading. */
export function useBundles(): EntryOf<"bundle">[] | null {
  const standard = useEntries("bundle");
  return useCompanion().farmBundles ?? standard;
}

/** Entries by id, in the order given. Unknown ids are skipped. */
export function useEntriesById(ids: string[]): Entry[] | null {
  const { revision, reportError, farmBundles: own } = useCompanion();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const key = JSON.stringify(ids);
  useEffect(() => {
    let current = true;
    const wanted = JSON.parse(key) as string[];
    api.getEntries(wanted).then((found) => {
      if (!current) return;
      const byId = new Map([...found, ...(own ?? [])].map((entry) => [entry.id, entry]));
      setEntries(wanted.flatMap((id) => byId.get(id) ?? []));
    }, (error: unknown) => { if (current) reportError(error); });
    return () => { current = false; };
  }, [key, own, revision, reportError]);
  return entries;
}
