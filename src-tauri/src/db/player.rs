use std::path::Path;
use std::sync::{Mutex, MutexGuard};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::Result;

const SCHEMA_VERSION: i64 = 1;

/// Documents the frontend may read and write. Settings go through their own
/// commands because changing them has side effects.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PlayerKey {
    Pins,
    DismissedNotices,
    BundleProgress,
    Objectives,
}

impl PlayerKey {
    fn as_str(self) -> &'static str {
        match self {
            Self::Pins => "pins",
            Self::DismissedNotices => "dismissed_notices",
            Self::BundleProgress => "bundle_progress",
            Self::Objectives => "objectives",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SourceMode {
    /// The save file, then the manual date.
    #[default]
    Auto,
    Manual,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum Language {
    #[default]
    #[serde(rename = "en")]
    English,
    #[serde(rename = "pt-BR")]
    Portuguese,
}

impl Language {
    /// The code the frontend and the game's file names use.
    pub fn code(self) -> &'static str {
        match self {
            Self::English => "en",
            Self::Portuguese => "pt-BR",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub language: Language,
    pub toggle_shortcut: String,
    pub click_through_shortcut: String,
    pub opacity: f64,
    pub readable_font: bool,
    pub source_mode: SourceMode,
    /// Save folder name; `None` follows the most recently written save.
    pub save_slot: Option<String>,
    /// Who the player is married to; used when the date is set by hand.
    pub spouse: Option<String>,
    /// Overrides automatic detection of the game folder.
    pub game_path: Option<String>,
    pub notify_birthdays: bool,
    pub notify_festivals: bool,
    pub notify_seasonal: bool,
    pub notify_reminders: bool,
    /// Look for a new version of the app when it starts, and daily.
    pub check_updates: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            language: Language::default(),
            toggle_shortcut: "Ctrl+Shift+Tab".into(),
            click_through_shortcut: "Ctrl+Shift+X".into(),
            opacity: 1.0,
            readable_font: false,
            source_mode: SourceMode::Auto,
            save_slot: None,
            spouse: None,
            game_path: None,
            notify_birthdays: true,
            notify_festivals: true,
            notify_seasonal: true,
            notify_reminders: true,
            check_updates: true,
        }
    }
}

pub struct PlayerDb(Mutex<Connection>);

impl PlayerDb {
    pub fn open(path: &Path) -> Result<Self> {
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS documents (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
        )?;
        conn.pragma_update(None, "user_version", SCHEMA_VERSION)?;
        Ok(Self(Mutex::new(conn)))
    }

    fn conn(&self) -> MutexGuard<'_, Connection> {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn read(&self, key: &str) -> Result<Option<String>> {
        Ok(self
            .conn()
            .query_row("SELECT value FROM documents WHERE key = ?1", [key], |row| row.get(0))
            .optional()?)
    }

    fn write(&self, key: &str, value: &str) -> Result<()> {
        self.conn().execute(
            "INSERT INTO documents (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )?;
        Ok(())
    }

    pub fn get(&self, key: PlayerKey) -> Result<Option<Value>> {
        self.read(key.as_str())?
            .map(|text| Ok(serde_json::from_str(&text)?))
            .transpose()
    }

    pub fn set(&self, key: PlayerKey, value: &Value) -> Result<()> {
        self.write(key.as_str(), &serde_json::to_string(value)?)
    }

    pub fn settings(&self) -> Result<Settings> {
        match self.read("settings")? {
            Some(text) => Ok(serde_json::from_str(&text)?),
            None => Ok(Settings::default()),
        }
    }

    pub fn save_settings(&self, settings: &Settings) -> Result<()> {
        self.write("settings", &serde_json::to_string(settings)?)
    }

    pub fn manual_date(&self) -> Result<Option<crate::state::GameDate>> {
        self.read("manual_date")?
            .map(|text| Ok(serde_json::from_str(&text)?))
            .transpose()
    }

    pub fn save_manual_date(&self, date: crate::state::GameDate) -> Result<()> {
        self.write("manual_date", &serde_json::to_string(&date)?)
    }
}
