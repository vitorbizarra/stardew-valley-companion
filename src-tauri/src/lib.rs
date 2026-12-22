mod commands;
mod db;
mod error;
mod game;
mod overlay;
mod state;

use std::fs;

use tauri::http::{header, Request, Response, StatusCode};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Manager, WebviewWindowBuilder, WindowEvent, Wry};

use db::{KnowledgeDb, Language, PlayerDb};
use overlay::OverlayManager;
use state::GameStateService;

// Used by `examples/dump_assets.rs`.
pub use game::import::decode_assets;

pub fn run() {
    tauri::Builder::default()
        // Must come first: a second launch only brings up the running overlay.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| report(overlay::show(app))))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(overlay::WINDOW_STATE)
                .build(),
        )
        .register_uri_scheme_protocol("sprite", |ctx, request| {
            serve_sprite(ctx.app_handle(), &request)
        })
        .setup(|app| Ok(setup(app)?))
        .on_window_event(|window, event| {
            // Alt+F4 hides; quitting is done from the tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                report(overlay::hide(window.app_handle()));
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::hide_overlay,
            commands::enable_click_through,
            commands::shortcut_errors,
            commands::game_state,
            commands::set_manual_date,
            commands::list_saves,
            commands::get_settings,
            commands::save_settings,
            commands::player_get,
            commands::player_set,
            commands::list_entries,
            commands::get_entries,
            commands::search,
            commands::knowledge_status,
            commands::decode_game_assets,
            commands::apply_import,
            commands::check_update,
            commands::install_update,
        ])
        .run(tauri::generate_context!())
        .expect("could not start Stardew Valley Companion");
}

fn setup(app: &mut App) -> error::Result<()> {
    let data_dir = app.path().app_data_dir()?;
    fs::create_dir_all(&data_dir)?;
    let player = PlayerDb::open(&data_dir.join("player.db"))?;
    let settings = player.settings()?;
    app.manage(player);
    app.manage(KnowledgeDb::open(&data_dir.join("knowledge.db"), settings.language)?);
    app.manage(GameStateService::default());
    app.manage(OverlayManager::default());

    let handle = app.handle().clone();
    state::refresh_and_emit(&handle)?;

    // The window is created here, not from the config, so that no command can
    // run before the state above exists.
    let config = app
        .config()
        .app
        .windows
        .first()
        .cloned()
        .ok_or_else(|| error::AppError::msg("no window is configured"))?;
    WebviewWindowBuilder::from_config(&handle, &config)?.build()?;

    build_tray(app, settings.language)?;
    overlay::apply_shortcuts(&handle, &settings);
    overlay::show(&handle)?;
    state::spawn_poller(handle);
    Ok(())
}

/// Kept to rename the tray's items when the language changes.
struct TrayItems {
    open: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

fn tray_labels(language: Language) -> (&'static str, &'static str) {
    match language {
        Language::English => ("Open companion", "Quit"),
        Language::Portuguese => ("Abrir o companion", "Sair"),
    }
}

fn label_tray(app: &AppHandle, language: Language) -> tauri::Result<()> {
    let (open, quit) = tray_labels(language);
    let items = app.state::<TrayItems>();
    items.open.set_text(open)?;
    items.quit.set_text(quit)
}

fn build_tray(app: &App, language: Language) -> tauri::Result<()> {
    let (open_label, quit_label) = tray_labels(language);
    let open = MenuItem::with_id(app, "open", open_label, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", quit_label, true, None::<&str>)?;
    let mut tray = TrayIconBuilder::new()
        .tooltip("Stardew Valley Companion")
        .menu(&Menu::with_items(app, &[&open, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => report(overlay::show(app)),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                report(overlay::toggle(tray.app_handle()));
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    app.manage(TrayItems { open, quit });
    Ok(())
}

/// Serves `http://sprite.localhost/<entry id>` from the knowledge base.
fn serve_sprite(app: &AppHandle, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let id = percent_decode(request.uri().path().trim_start_matches('/'));
    let sprite = app
        .try_state::<KnowledgeDb>()
        .and_then(|knowledge| knowledge.sprite(&id).ok().flatten());
    let (status, body) = match sprite {
        Some(png) => (StatusCode::OK, png),
        None => (StatusCode::NOT_FOUND, Vec::new()),
    };
    let mut response = Response::new(body);
    *response.status_mut() = status;
    let headers = response.headers_mut();
    headers.insert(header::CONTENT_TYPE, header::HeaderValue::from_static("image/png"));
    // An import can replace any sprite.
    headers.insert(header::CACHE_CONTROL, header::HeaderValue::from_static("no-cache"));
    response
}

fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let escaped = (bytes[i] == b'%')
            .then(|| text.get(i + 1..i + 3))
            .flatten()
            .and_then(|hex| u8::from_str_radix(hex, 16).ok());
        match escaped {
            Some(byte) => {
                out.push(byte);
                i += 3;
            }
            None => {
                out.push(bytes[i]);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn report(result: error::Result<()>) {
    if let Err(error) = result {
        eprintln!("{error}");
    }
}

#[cfg(test)]
mod tests {
    use super::percent_decode;

    #[test]
    fn decodes_sprite_ids() {
        assert_eq!(percent_decode("item%3A(O)24"), "item:(O)24");
        assert_eq!(percent_decode("npc%3AMister%20Qi"), "npc:Mister Qi");
        assert_eq!(percent_decode("100%"), "100%");
    }
}
