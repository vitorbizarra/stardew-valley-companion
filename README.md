# Stardew Valley Companion

An offline, always-on-top journal for Stardew Valley. Press **Ctrl+Shift+Tab** to see today's date,
birthdays and festivals, and **Ctrl+K** inside it to search the encyclopedia.

> Status: first implementation. The release build runs; its installer has not been tried yet. See the
> roadmap in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it

Needs Node 24, Rust 1.94 or newer, and the Visual Studio C++ build tools.

```sh
npm install
npm run tauri dev      # development
npm run tauri build    # installer in src-tauri/target/release/bundle
```

Checks: `npm run typecheck` and `npm test`, and `cargo test` and `cargo clippy` in `src-tauri`.

Set the game to **Windowed borderless** or **Windowed**: nothing can draw over exclusive fullscreen.
Closing the window hides it; quit from the tray icon.

## Language

English or Brazilian Portuguese, in Settings. Names follow the game's official translation.

## Shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+Shift+Tab | Show or hide (can be changed) |
| Ctrl+Shift+X | Let clicks through to the game (can be changed) |
| Ctrl+K | Search |
| Esc | Back, then hide |

## How it follows your game

It is a separate program, not a mod: it reads the date and the Community Center bundles from your save
file and changes nothing in the game. The time of day is not in the save, so it is not shown.

---

Unofficial fan project, not affiliated with ConcernedApe. No game art or text is included; the app
reads them from your own copy of the game.
