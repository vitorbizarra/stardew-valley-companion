//! OverlayManager: visibility, click-through, focus hand-off and shortcuts.

use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

use crate::db::Settings;
use crate::error::{AppError, Result};

pub const WINDOW_STATE: StateFlags = StateFlags::SIZE.union(StateFlags::POSITION);
const CLICK_THROUGH_EVENT: &str = "click-through";

#[derive(Default)]
pub struct OverlayManager {
    click_through: AtomicBool,
    /// Window that had focus before the overlay, usually the game.
    previous_window: AtomicIsize,
    shortcut_errors: Mutex<Vec<String>>,
}

fn window(app: &AppHandle) -> Result<WebviewWindow> {
    app.get_webview_window("main").ok_or_else(|| AppError::msg("the overlay window is missing"))
}

pub fn show(app: &AppHandle) -> Result<()> {
    let window = window(app)?;
    let manager = app.state::<OverlayManager>();
    if !window.is_visible()? {
        manager.previous_window.store(focus::current(), Ordering::Relaxed);
    }
    // Opening always restores normal input, so the overlay can never get stuck
    // in click-through mode.
    set_click_through(app, false)?;
    window.show()?;
    window.set_always_on_top(true)?;
    window.set_focus()?;
    Ok(())
}

pub fn hide(app: &AppHandle) -> Result<()> {
    window(app)?.hide()?;
    app.save_window_state(WINDOW_STATE)
        .map_err(|e| AppError::msg(format!("could not save the window position: {e}")))?;
    let previous = app.state::<OverlayManager>().previous_window.swap(0, Ordering::Relaxed);
    focus::restore(previous);
    Ok(())
}

pub fn toggle(app: &AppHandle) -> Result<()> {
    if window(app)?.is_visible()? {
        hide(app)
    } else {
        show(app)
    }
}

pub fn set_click_through(app: &AppHandle, enabled: bool) -> Result<()> {
    window(app)?.set_ignore_cursor_events(enabled)?;
    let manager = app.state::<OverlayManager>();
    if manager.click_through.swap(enabled, Ordering::Relaxed) != enabled {
        app.emit(CLICK_THROUGH_EVENT, enabled)?;
    }
    if enabled {
        focus::restore(manager.previous_window.load(Ordering::Relaxed));
    }
    Ok(())
}

fn toggle_click_through(app: &AppHandle) -> Result<()> {
    if !window(app)?.is_visible()? {
        return Ok(());
    }
    let enabled = app.state::<OverlayManager>().click_through.load(Ordering::Relaxed);
    set_click_through(app, !enabled)
}

/// Registers the player's shortcuts. A failure, usually because another program
/// owns the combination, is kept for the settings page instead of being fatal.
pub fn apply_shortcuts(app: &AppHandle, settings: &Settings) {
    let shortcuts = app.global_shortcut();
    let mut errors = Vec::new();
    if let Err(error) = shortcuts.unregister_all() {
        errors.push(error.to_string());
    }
    let actions: [(&str, fn(&AppHandle) -> Result<()>); 2] = [
        (&settings.toggle_shortcut, toggle),
        (&settings.click_through_shortcut, toggle_click_through),
    ];
    for (keys, action) in actions {
        let registered = shortcuts.on_shortcut(keys, move |app, _, event| {
            if event.state == ShortcutState::Pressed {
                if let Err(error) = action(app) {
                    eprintln!("shortcut failed: {error}");
                }
            }
        });
        if let Err(error) = registered {
            errors.push(format!("{keys}: {error}"));
        }
    }
    *app.state::<OverlayManager>().shortcut_errors.lock().unwrap_or_else(|p| p.into_inner()) =
        errors;
}

pub fn shortcut_errors(app: &AppHandle) -> Vec<String> {
    app.state::<OverlayManager>()
        .shortcut_errors
        .lock()
        .unwrap_or_else(|p| p.into_inner())
        .clone()
}

/// Gives keyboard focus back to the game, so the player does not have to click it.
#[cfg(windows)]
mod focus {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, IsWindow, SetForegroundWindow,
    };

    pub fn current() -> isize {
        // SAFETY: takes no arguments and may return null, stored as 0.
        unsafe { GetForegroundWindow() as isize }
    }

    pub fn restore(window: isize) {
        let hwnd = window as HWND;
        // SAFETY: a stale handle is rejected by IsWindow, and both calls accept any value.
        unsafe {
            if !hwnd.is_null() && IsWindow(hwnd) != 0 {
                SetForegroundWindow(hwnd);
            }
        }
    }
}

#[cfg(not(windows))]
mod focus {
    pub fn current() -> isize {
        0
    }

    pub fn restore(_window: isize) {}
}
