# Stardew Valley Companion

**English** · [Português (Brasil)](README.pt-BR.md)

A journal that opens on top of Stardew Valley. Press **Ctrl+Shift+Tab** while you play to see what
matters today, look something up, and get back to the farm. It works offline and is not a mod.

| Today | Map | Community Center |
| --- | --- | --- |
| ![Today page with a birthday and gift ideas](docs/screenshots/en/today.png) | ![Map of the valley in fall](docs/screenshots/en/map.png) | ![Bundles with donated items ticked](docs/screenshots/en/community-center.png) |
| **Search** | **Fishing** | **Characters** |
| ![Search results for pumpkin](docs/screenshots/en/search.png) | ![Fish available this season](docs/screenshots/en/fishing.png) | ![Leah's routine for the day](docs/screenshots/en/character.png) |

## What it does

- **Follows your farm.** Reads the date, your Community Center donations and who you married from your save.
- **Tells you what is on today:** birthdays with gift ideas, festivals, TV recipes, the Traveling Cart, the end of the season.
- **Encyclopedia** of items, recipes, crops, fish, places and characters, with search.
- **Map** of the valley and Ginger Island with clickable places.
- **Planning help:** fish in season, the most profitable crops to plant today, routines, a to-do list.
- **English and Brazilian Portuguese**, with the game's official names.

## Install

You need Windows 10 or 11 (64-bit). Having Stardew Valley on the same computer is recommended: the app
takes portraits, icons and item descriptions from it. It was made with version 1.6.15.

1. Open the [latest release](../../releases/latest) and download the file ending in `_x64-setup.exe`.
2. Run it. Windows may show **"Windows protected your PC"**, because the installer has no paid digital
   signature. If you downloaded it from this page, choose **More info**, then **Run anyway**.
3. Follow the steps. It installs for your user only, without asking for administrator rights.
4. Open **Stardew Valley Companion** from the Start menu. If the game is installed, its art and texts are
   imported by themselves in a few seconds.
5. In the game's options, set the window mode to **Windowed Borderless** or **Windowed**. Nothing can be
   drawn over exclusive fullscreen.

To check the download, compare the result of `Get-FileHash <file>` in PowerShell with `SHA256SUMS.txt`
from the same release.

**Update:** the app tells you when there is a new version, and installs it when you press **Update**. Your
settings and notes are kept.
**Uninstall:** Windows Settings > Apps. Your game and saves are never touched.

## Use

| Keys | Action |
| --- | --- |
| Ctrl+Shift+Tab | Show or hide (can be changed) |
| Ctrl+Shift+X | Let clicks through to the game (can be changed) |
| Ctrl+K | Search |
| Esc | Back, then hide |

Closing the window only hides it. To quit, right-click the icon in the Windows tray.

### If something is off

- **The date is wrong.** The game only saves when you sleep, so a farm you have just loaded shows up after
  the first night. Choose the farm in Settings, or set the date by hand. Multiplayer guests have no save
  and always set it by hand.
- **There are no portraits or icons.** The game was not found. Enter its folder in Settings > Game art and
  texts, then use Import from game.
- **A shortcut does nothing, or gets in the way of another program.** Shortcuts work in every window. Change them in Settings.
- **The time of day is missing.** It is not in the save, so the app cannot know it.

## Privacy

The app only reads the game's files and your saves, and never changes them. What it stores stays in
`%APPDATA%\com.stardewcompanion.overlay`. The only use of the internet is asking GitHub whether there is a
new version, which can be turned off in Settings. Nothing about you or your farm is sent.

## Development

Needs Node 24, Rust 1.94 or newer, and the Visual Studio C++ build tools.

```sh
npm install
npm run tauri dev      # development
npm run tauri build    # installer in src-tauri/target/release/bundle/nsis
```

Checks: `npm run typecheck` and `npm test`, and `cargo test` and `cargo clippy` in `src-tauri`.
How it works and what comes next: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Publish a release

The version lives in `package.json`. Describe the new one in [CHANGELOG.md](CHANGELOG.md),
commit everything, and on `main`:

```sh
npm version minor            # or patch, or major: commits and creates the tag
git push --follow-tags
```

The [Release workflow](.github/workflows/release.yml) runs the tests, builds and signs the installer, tries
it on a clean machine, checks that an older version can update to it, and creates a **draft** release.
Review it on GitHub and press **Publish**: from then on, installed apps offer the update.

The signing key is the repository secret `TAURI_SIGNING_PRIVATE_KEY`; its public half is in
`src-tauri/tauri.conf.json`. Keep a backup: without it, installed apps refuse new versions.

## License

[MIT](LICENSE), for the code. It does not cover the game's art in the screenshots.

---

Unofficial fan project, not affiliated with ConcernedApe. Stardew Valley and its art belong to
ConcernedApe. The app ships no game art or prose and reads them from your own copy; they appear here only
in screenshots, which use a made-up farm.
