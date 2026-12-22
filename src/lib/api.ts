/** Typed access to the Rust commands in src-tauri/src/commands.rs. */
import { invoke } from "@tauri-apps/api/core";
import type { Language } from "../i18n/index.ts";
import type { Entry, EntryInput, EntryOf, GameDate, Kind, SpriteRef } from "./types.ts";

/** One Community Center bundle as the farm's save has it. */
export interface SavedBundle {
  /** "Pantry/0": room and number, as in the game's Data/Bundles. */
  key: string;
  line: string;
  /** By slot. May be longer than the bundle's list of items. */
  donated: boolean[];
}

export interface Snapshot {
  source: "save" | "manual";
  date: GameDate;
  farm: string | null;
  farmer: string | null;
  /** The save folder's name; null when the date is set by hand. */
  saveId: string | null;
  /** Empty when the save cannot tell. */
  bundles: SavedBundle[];
  /** Internal name ("Leah") of whoever lives with the player as spouse or roommate. */
  spouse: string | null;
  /** Today's weather in the valley, or null when unknown. */
  raining: boolean | null;
}

export interface GameState {
  snapshot: Snapshot | null;
  warning: string | null;
}

export interface Settings {
  language: Language;
  toggleShortcut: string;
  clickThroughShortcut: string;
  opacity: number;
  readableFont: boolean;
  sourceMode: "auto" | "manual";
  saveSlot: string | null;
  /** Used when the date is set by hand; a save knows by itself. */
  spouse: string | null;
  gamePath: string | null;
  notifyBirthdays: boolean;
  notifyFestivals: boolean;
  notifySeasonal: boolean;
  notifyReminders: boolean;
  checkUpdates: boolean;
}

export interface SaveSlot {
  id: string;
  farm: string | null;
  farmer: string | null;
  date: GameDate | null;
  modified: number;
}

export interface KnowledgeStatus {
  source: "seed" | "game";
  gameVersion: string | null;
  gamePath: string | null;
  /** The game's data, or the chosen language, differs from what was last imported. */
  importAvailable: boolean;
  /** The imported art is what this version of the app expects. */
  artCurrent: boolean;
}

export interface AvailableUpdate {
  version: string;
  notes: string;
}

export interface SearchHit {
  id: string;
  kind: Kind;
  name: string;
  subtitle: string;
}

export interface Objective {
  id: string;
  text: string;
  done: boolean;
}

export interface PlayerDocuments {
  pins: string[];
  dismissedNotices: string[];
  bundleProgress: string[];
  objectives: Objective[];
}

export const api = {
  hideOverlay: () => invoke<void>("hide_overlay"),
  enableClickThrough: () => invoke<void>("enable_click_through"),
  shortcutErrors: () => invoke<string[]>("shortcut_errors"),

  gameState: () => invoke<GameState>("game_state"),
  setManualDate: (date: GameDate) => invoke<void>("set_manual_date", { date }),
  listSaves: () => invoke<SaveSlot[]>("list_saves"),

  getSettings: () => invoke<Settings>("get_settings"),
  saveSettings: (settings: Settings) => invoke<void>("save_settings", { settings }),
  playerGet: <K extends keyof PlayerDocuments>(key: K) =>
    invoke<PlayerDocuments[K] | null>("player_get", { key }),
  playerSet: <K extends keyof PlayerDocuments>(key: K, value: PlayerDocuments[K]) =>
    invoke<void>("player_set", { key, value }),

  listEntries: <K extends Kind>(kinds: K[]) => invoke<EntryOf<K>[]>("list_entries", { kinds }),
  getEntries: (ids: string[]) => invoke<Entry[]>("get_entries", { ids }),
  search: (query: string) => invoke<SearchHit[]>("search", { query }),

  knowledgeStatus: () => invoke<KnowledgeStatus>("knowledge_status"),
  decodeGameAssets: (names: string[]) =>
    invoke<{ assets: Record<string, unknown>; gameVersion: string | null }>("decode_game_assets", { names }),
  /** `sprites` are images that belong to no entry, by id. */
  applyImport: (entries: EntryInput[], sprites: Record<string, SpriteRef>, gameVersion: string | null, language: Language) =>
    invoke<void>("apply_import", { entries, sprites, gameVersion, language }),

  checkUpdate: () => invoke<AvailableUpdate | null>("check_update"),
  /** The app closes and opens again when this works. */
  installUpdate: () => invoke<void>("install_update"),
};

export const spriteUrl = (entryId: string) => `http://sprite.localhost/${encodeURIComponent(entryId)}`;
