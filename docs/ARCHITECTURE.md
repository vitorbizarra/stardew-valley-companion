# Architecture

An offline overlay for Stardew Valley: Tauri 2 (Rust) + React + TypeScript + SQLite.

## Modules

| Module | Where | Does |
| --- | --- | --- |
| OverlayManager | `src-tauri/src/overlay.rs` | Show/hide, always on top, click-through, focus hand-off, global shortcuts |
| GameStateProvider | `src-tauri/src/state/` | One trait, two sources: `save.rs` and the manual date |
| WikiService, SearchService | `src-tauri/src/db/knowledge.rs` | Entries, sprites and FTS5 search |
| SettingsService, player data | `src-tauri/src/db/player.rs` | Settings, pins, dismissed notices, bundle progress, to-do list |
| Game import | `src-tauri/src/game/`, `src/import/` | Reads the installed game's XNB files |
| Bundles | `src/lib/bundles.ts` | Parses bundle data from the game and from the save |
| CalendarService | `src/lib/calendar.ts` | Date arithmetic, routines, harvest counts |
| NotificationService | `src/lib/notices.ts` | What to tell the player today |

`src/lib/api.ts` is the only frontend file that calls Rust; it mirrors `src-tauri/src/commands.rs`.

## Decisions

### Where the date comes from

In *automatic* mode the first source with an answer wins:

1. **Save file.** `SaveGameInfo` in the most recently written save, or in a farm the player picks.
2. **Manual date.** Also used exclusively when the player chooses "Set by hand".

A day only ends by sleeping, and sleeping saves the game after advancing the date. So the save holds
the day being played, not the previous one. It is wrong in two cases, both solved by a
manual date: another farm was loaded but not slept in yet, and multiplayer guests, who have no save.

The app is not a mod and needs none, by choice. The cost is that the time of day is unknown.
Reading game memory was rejected: it breaks with each update and looks like cheating software.

### Where the bundles come from

The full save, next to `SaveGameInfo`, holds the farm's bundle list (`bundleData`, remixed or not) and
the donations (`bundles`). Rust extracts both when the save changes; `src/lib/bundles.ts` turns them into
entries that replace the standard ones with the same id. Ticks made by hand are kept per farm.

### Where the encyclopedia comes from

The repository ships no game art or prose, apart from the README's screenshots. `resources/seed.json` (and `seed.pt-BR.json`) holds facts (names, prices, dates,
places) plus descriptions written for this app, so everything works without the game installed.
When the game is found, the app imports portraits, sprites and item descriptions from the player's
own copy, read-only, and repeats that after a game update.

One implementation shapes both: `src/import/transform.ts`. To rebuild the seed, see `tools/build-seed.ts`.

Knowledge the game keeps in code (opening hours, advice, machine products) is in `src/import/curated.ts`.

`schema.json` describes the game's data classes for version 1.6.15. If an update changes them, the
import fails with a message, the previous data stays, and the schema has to be regenerated.

### Languages

English and Brazilian Portuguese, chosen in Settings (`language`). English text is the key: `t("Search")`
looks it up in `src/i18n/ui.pt-BR.ts`, and the type checker rejects a text that is not there. Texts written
for `src/import/` are translated in `content.pt-BR.ts`. Game terms follow the official translation.

Names and descriptions come from the game's own `*.pt-BR.xnb` files, so changing the language imports again;
without the game, the seed of that language is loaded. Season names, weekdays, room names and bundle names
stay in English inside the code because the game uses them as keys: translate them only when showing them.

To add a language: `LANGUAGES` in `src/i18n/index.ts`, its dictionaries, `Language` in
`src-tauri/src/db/player.rs`, the tray labels in `lib.rs`, and `npm run build-seed`.

### Where the map comes from

The pictures are the game's own menu maps (`LooseSprites/map*`), imported like sprites under `map:` ids,
one per season for the valley. `Data/WorldMap` says where each place is; `src/import/maps.ts` links those
areas to the app's locations. Without the game installed there is no picture, only the list of places.

The interface is drawn with game art too: `src/import/icons.ts` lists the icons and menu boxes, and
`.game-art` in `src/styles.css` applies them. Without the game, the app's own drawings and CSS stand in.

### Updates

`tauri-plugin-updater` reads `latest.json` from the newest published GitHub release, when the app opens and
once a day. Nothing is downloaded until the player agrees, and only installers signed with the project's key
are accepted. `tools/try-update.ts` proves the whole path in the release workflow.

### Two databases

`knowledge.db` can be deleted at any time and is rebuilt. `player.db` is what the player would miss.
Both are in `%APPDATA%\com.stardewcompanion.overlay`.

## Known limits

- **Exclusive fullscreen**: no ordinary window can draw over it. Use "Windowed borderless" or "Windowed".
- **Shortcuts are global**: while the app runs, `Ctrl+Shift+Tab` no longer reaches browsers and
  editors, where it means "previous tab". It can be changed in Settings.
- **Pause**: the game may pause when the overlay takes focus, depending on its own
  "Pause when game window is inactive" option.
- **Community Center**: without a save (date set by hand, or a multiplayer guest) only the standard
  bundles are known. Donations made today show up after sleeping, so the player can tick them early.
- **Routines** ignore hearts and story events, so the UI says they can change. For the player's spouse
  the save tells who it is and whether it rains; where they stand on the farm is decided while playing.
- **Maps**: only the two world maps, with the standard farm and without changes the player unlocks
  (the movie theater, island upgrades). There are no close-ups of each area.

## Roadmap

| Phase | State |
| --- | --- |
| 1. Foundation | Working |
| 2. Core experience | Working |
| 3. Wiki | Working. World map done; close-ups of each area are not planned yet |
| 4. Game integration | Working. Date and bundles from the save file, with a manual fallback |
| 5. Polish | Not started: performance measurements, more art, customization |
