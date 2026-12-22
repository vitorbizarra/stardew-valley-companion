use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

const STEAM_SUBDIR: &str = "steamapps/common/Stardew Valley";

/// Finds the game folder: the player's override first, then Steam libraries,
/// then the usual GOG and Xbox folders.
pub fn find_game(override_path: Option<&str>) -> Option<PathBuf> {
    if let Some(path) = override_path.filter(|p| !p.trim().is_empty()) {
        // A wrong override is reported as "not found" rather than hidden by a guess.
        return Some(PathBuf::from(path.trim())).filter(|p| is_game_dir(p));
    }
    let mut candidates: Vec<PathBuf> = steam_libraries()
        .into_iter()
        .map(|library| library.join(STEAM_SUBDIR))
        .collect();
    candidates.extend(
        [
            "C:/GOG Games/Stardew Valley",
            "C:/Program Files (x86)/GOG Galaxy/Games/Stardew Valley",
            "C:/XboxGames/Stardew Valley/Content",
        ]
        .map(PathBuf::from),
    );
    candidates.into_iter().find(|path| is_game_dir(path))
}

/// Bump when what `src/import/` produces changes, so existing installs re-import.
const IMPORT_VERSION: u32 = 2;

/// Changes whenever a game update rewrites its item data.
pub fn fingerprint(game: &Path) -> Option<String> {
    let meta = fs::metadata(content_dir(game).join("Data/Objects.xnb")).ok()?;
    let modified = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    Some(format!("{IMPORT_VERSION}-{}-{}", meta.len(), modified.as_secs()))
}

pub fn content_dir(game: &Path) -> PathBuf {
    game.join("Content")
}

fn is_game_dir(path: &Path) -> bool {
    content_dir(path).join("Data/Objects.xnb").is_file()
}

fn steam_libraries() -> Vec<PathBuf> {
    let Some(root) = steam_root() else {
        return Vec::new();
    };
    let mut libraries = vec![root.clone()];
    if let Ok(text) = fs::read_to_string(root.join("steamapps/libraryfolders.vdf")) {
        libraries.extend(parse_library_folders(&text));
    }
    libraries
}

#[cfg(windows)]
fn steam_root() -> Option<PathBuf> {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    let from_registry = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Software\\Valve\\Steam")
        .and_then(|key| key.get_value::<String, _>("SteamPath"))
        .ok()
        .map(PathBuf::from);
    from_registry
        .or_else(|| Some(PathBuf::from("C:/Program Files (x86)/Steam")))
        .filter(|path| path.is_dir())
}

#[cfg(not(windows))]
fn steam_root() -> Option<PathBuf> {
    let home = PathBuf::from(std::env::var_os("HOME")?);
    Some(home.join(".local/share/Steam")).filter(|path| path.is_dir())
}

/// Pulls the `"path"  "D:\\SteamLibrary"` lines out of Steam's VDF file.
fn parse_library_folders(vdf: &str) -> Vec<PathBuf> {
    vdf.lines()
        .filter_map(|line| line.trim().strip_prefix("\"path\""))
        .map(|value| PathBuf::from(value.trim().trim_matches('"').replace("\\\\", "\\")))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_steam_library_paths() {
        let vdf = "\"0\"\n{\n\t\"path\"\t\t\"D:\\\\SteamLibrary\"\n\t\"label\"\t\t\"\"\n}";
        assert_eq!(parse_library_folders(vdf), [PathBuf::from("D:\\SteamLibrary")]);
    }
}
