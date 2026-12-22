//! GameStateProvider: where the in-game date comes from.

mod save;

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::db::{PlayerDb, SourceMode};
use crate::error::{AppError, Result};

pub use save::{SaveSlot, SavedBundle};

const POLL_INTERVAL: Duration = Duration::from_secs(3);
pub const CHANGED_EVENT: &str = "game-state";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct GameDate {
    pub year: u32,
    /// 0 = spring … 3 = winter, as in the game's own save format.
    pub season: u8,
    pub day: u8,
}

impl GameDate {
    pub fn new(year: u32, season: u8, day: u8) -> Result<Self> {
        if year == 0 || season > 3 || !(1..=28).contains(&day) {
            return Err(AppError::msg("that is not a valid Stardew Valley date"));
        }
        Ok(Self { year, season, day })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Source {
    Save,
    Manual,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub source: Source,
    pub date: GameDate,
    pub farm: Option<String>,
    pub farmer: Option<String>,
    /// Save folder name.
    pub save_id: Option<String>,
    /// Empty when the source cannot tell.
    pub bundles: Vec<SavedBundle>,
    /// Internal name of the character who lives with the player.
    pub spouse: Option<String>,
    /// Today's weather in the valley, when known.
    pub raining: Option<bool>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameState {
    /// `None` until a source is available or the player sets a date.
    pub snapshot: Option<Snapshot>,
    /// Why a better source could not be used, if one failed.
    pub warning: Option<String>,
}

/// `Ok(None)` means "nothing to offer right now", which is normal; `Err` means
/// the source exists but could not be read.
trait GameStateProvider: Send {
    fn read(&mut self) -> Result<Option<Snapshot>>;
}

struct ManualProvider<'a>(&'a PlayerDb);

impl GameStateProvider for ManualProvider<'_> {
    fn read(&mut self) -> Result<Option<Snapshot>> {
        let spouse = self.0.settings()?.spouse;
        Ok(self.0.manual_date()?.map(|date| Snapshot {
            source: Source::Manual,
            date,
            farm: None,
            farmer: None,
            save_id: None,
            bundles: Vec::new(),
            spouse,
            raining: None,
        }))
    }
}

#[derive(Default)]
pub struct GameStateService {
    save: Mutex<save::SaveProvider>,
    current: Mutex<GameState>,
}

impl GameStateService {
    pub fn current(&self) -> GameState {
        lock(&self.current).clone()
    }

    /// Re-reads the sources in priority order; returns the state if it changed.
    pub fn refresh(&self, player: &PlayerDb) -> Result<Option<GameState>> {
        let settings = player.settings()?;
        let mut save = lock(&self.save);
        save.slot = settings.save_slot;

        let mut manual = ManualProvider(player);
        let providers: Vec<&mut dyn GameStateProvider> = match settings.source_mode {
            SourceMode::Auto => vec![&mut *save, &mut manual],
            SourceMode::Manual => vec![&mut manual],
        };

        let mut next = GameState::default();
        for provider in providers {
            match provider.read() {
                Ok(Some(snapshot)) => {
                    next.snapshot = Some(snapshot);
                    break;
                }
                Ok(None) => {}
                Err(error) => next.warning = Some(error.to_string()),
            }
        }

        let mut current = lock(&self.current);
        if *current == next {
            return Ok(None);
        }
        *current = next.clone();
        Ok(Some(next))
    }
}

/// Refreshes and tells the UI when something changed.
pub fn refresh_and_emit(app: &AppHandle) -> Result<()> {
    let changed = app.state::<GameStateService>().refresh(&app.state::<PlayerDb>())?;
    if let Some(state) = changed {
        app.emit(CHANGED_EVENT, state)?;
    }
    Ok(())
}

/// Polling a few small files is cheaper and sturdier than file-system watchers,
/// which misfire on the temp-file-and-rename way the game writes saves.
pub fn spawn_poller(app: AppHandle) {
    thread::spawn(move || loop {
        if let Err(error) = refresh_and_emit(&app) {
            eprintln!("could not refresh the game state: {error}");
        }
        thread::sleep(POLL_INTERVAL);
    });
}

pub fn list_saves() -> Result<Vec<SaveSlot>> {
    save::list()
}

/// The folder that holds Stardew Valley's own data folder.
fn config_root() -> Option<PathBuf> {
    if cfg!(windows) {
        std::env::var_os("APPDATA").map(PathBuf::from)
    } else {
        std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config"))
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}
