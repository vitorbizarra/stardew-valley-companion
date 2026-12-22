//! Everything the frontend can ask for. Mirrored by `src/lib/api.ts`.

use std::collections::HashMap;

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, State};
use tauri_plugin_updater::UpdaterExt;

use crate::db::{
    Entry, EntryInput, KnowledgeDb, KnowledgeMeta, Language, PlayerDb, PlayerKey, SearchHit, Settings,
    SourceMode, SpriteRef,
};
use crate::error::{AppError, Result};
use crate::game::import::{self, DecodedAssets};
use crate::game::install;
use crate::overlay;
use crate::state::{self, GameDate, GameState, GameStateService, SaveSlot};

// Overlay

#[tauri::command]
pub fn hide_overlay(app: AppHandle) -> Result<()> {
    overlay::hide(&app)
}

#[tauri::command]
pub fn enable_click_through(app: AppHandle) -> Result<()> {
    overlay::set_click_through(&app, true)
}

#[tauri::command]
pub fn shortcut_errors(app: AppHandle) -> Vec<String> {
    overlay::shortcut_errors(&app)
}

// Game state

#[tauri::command]
pub fn game_state(service: State<'_, GameStateService>) -> GameState {
    service.current()
}

/// Setting a date by hand also stops automatic detection from overriding it.
#[tauri::command]
pub fn set_manual_date(app: AppHandle, player: State<'_, PlayerDb>, date: GameDate) -> Result<()> {
    let date = GameDate::new(date.year, date.season, date.day)?;
    player.save_manual_date(date)?;
    let mut settings = player.settings()?;
    settings.source_mode = SourceMode::Manual;
    player.save_settings(&settings)?;
    state::refresh_and_emit(&app)
}

#[tauri::command(async)]
pub fn list_saves() -> Result<Vec<SaveSlot>> {
    state::list_saves()
}

// Settings and player data

#[tauri::command]
pub fn get_settings(player: State<'_, PlayerDb>) -> Result<Settings> {
    player.settings()
}

#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    player: State<'_, PlayerDb>,
    knowledge: State<'_, KnowledgeDb>,
    settings: Settings,
) -> Result<()> {
    let previous = player.settings()?;
    player.save_settings(&settings)?;
    if previous.toggle_shortcut != settings.toggle_shortcut
        || previous.click_through_shortcut != settings.click_through_shortcut
    {
        overlay::apply_shortcuts(&app, &settings);
    }
    if previous.language != settings.language {
        knowledge.refresh_seed(settings.language)?;
        crate::label_tray(&app, settings.language)?;
    }
    state::refresh_and_emit(&app)
}

#[tauri::command]
pub fn player_get(player: State<'_, PlayerDb>, key: PlayerKey) -> Result<Option<Value>> {
    player.get(key)
}

#[tauri::command]
pub fn player_set(player: State<'_, PlayerDb>, key: PlayerKey, value: Value) -> Result<()> {
    player.set(key, &value)
}

// Encyclopedia

#[tauri::command(async)]
pub fn list_entries(knowledge: State<'_, KnowledgeDb>, kinds: Vec<String>) -> Result<Vec<Entry>> {
    knowledge.list(&kinds)
}

#[tauri::command(async)]
pub fn get_entries(knowledge: State<'_, KnowledgeDb>, ids: Vec<String>) -> Result<Vec<Entry>> {
    knowledge.get_many(&ids)
}

#[tauri::command(async)]
pub fn search(knowledge: State<'_, KnowledgeDb>, query: String) -> Result<Vec<SearchHit>> {
    knowledge.search(&query, 30)
}

// Import from the installed game

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeStatus {
    #[serde(flatten)]
    meta: KnowledgeMeta,
    game_path: Option<String>,
    /// The game is installed and its data, or the language, differs from what
    /// was last imported.
    import_available: bool,
    /// The imported art is what this version of the app expects.
    art_current: bool,
}

fn game_dir(player: &PlayerDb) -> Result<Option<std::path::PathBuf>> {
    Ok(install::find_game(player.settings()?.game_path.as_deref()))
}

#[tauri::command(async)]
pub fn knowledge_status(
    knowledge: State<'_, KnowledgeDb>,
    player: State<'_, PlayerDb>,
) -> Result<KnowledgeStatus> {
    let meta = knowledge.meta()?;
    let game = game_dir(&player)?;
    let fingerprint = game.as_deref().and_then(install::fingerprint);
    let art_current = fingerprint.is_none() || fingerprint == meta.fingerprint;
    let same_language = meta.language == player.settings()?.language.code();
    Ok(KnowledgeStatus {
        import_available: fingerprint.is_some() && !(art_current && same_language),
        art_current,
        game_path: game.map(|path| path.display().to_string()),
        meta,
    })
}

#[tauri::command(async)]
pub fn decode_game_assets(player: State<'_, PlayerDb>, names: Vec<String>) -> Result<DecodedAssets> {
    import::decode_assets(&require_game(&player)?, &names)
}

#[tauri::command(async)]
pub fn apply_import(
    knowledge: State<'_, KnowledgeDb>,
    player: State<'_, PlayerDb>,
    entries: Vec<EntryInput>,
    sprites: HashMap<String, SpriteRef>,
    game_version: Option<String>,
    language: Language,
) -> Result<()> {
    if entries.is_empty() {
        return Err(AppError::msg("the import produced no entries"));
    }
    let game = require_game(&player)?;
    let entry_sprites = entries.iter().filter_map(|e| Some((e.id.as_str(), e.sprite.as_ref()?)));
    let other_sprites = sprites.iter().map(|(id, sprite)| (id.as_str(), sprite));
    let sprites = import::build_sprites(&game, entry_sprites.chain(other_sprites))?;
    let version = game_version.unwrap_or_else(|| "unknown".into());
    let fingerprint = install::fingerprint(&game).unwrap_or_default();
    knowledge.replace_all(
        &entries,
        &sprites,
        &[
            ("source", "game"),
            ("game_version", &version),
            ("fingerprint", &fingerprint),
            ("language", language.code()),
        ],
    )
}

fn require_game(player: &PlayerDb) -> Result<std::path::PathBuf> {
    game_dir(player)?.ok_or_else(|| AppError::msg("Stardew Valley was not found on this computer"))
}

// App updates

#[derive(Serialize)]
pub struct AvailableUpdate {
    version: String,
    /// What changed, in plain text.
    notes: String,
}

/// The only command that reaches the internet, together with `install_update`.
#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<AvailableUpdate>> {
    let update = app.updater()?.check().await?;
    Ok(update.map(|update| AvailableUpdate {
        version: update.version,
        notes: update.body.unwrap_or_default(),
    }))
}

/// Downloads the new version, checks its signature and runs the installer. On
/// Windows the app closes here and the installer opens it again.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<()> {
    let update = app
        .updater()?
        .check()
        .await?
        .ok_or_else(|| AppError::msg("this is already the latest version"))?;
    update.download_and_install(|_, _| {}, || {}).await?;
    app.restart()
}
