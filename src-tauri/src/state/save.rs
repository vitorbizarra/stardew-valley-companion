//! Reads the date from `SaveGameInfo`.
//!
//! The game only saves overnight, right after the date advances. The latest
//! save therefore holds the day being played. It cannot reveal the time of day,
//! and it is wrong in two cases: another farm was loaded but not slept in yet,
//! or the player is a guest on someone else's farm.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;

use super::{config_root, GameDate, GameStateProvider, Snapshot, Source};
use crate::error::{AppError, Result};

const INFO_FILE: &str = "SaveGameInfo";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveSlot {
    pub id: String,
    pub farm: Option<String>,
    pub farmer: Option<String>,
    pub date: Option<GameDate>,
    /// Unix time in milliseconds.
    pub modified: u64,
}

#[derive(Default)]
pub struct SaveProvider {
    pub slot: Option<String>,
    /// Last file parsed, so an unchanged save is never read twice.
    cache: Option<(PathBuf, SystemTime, Snapshot)>,
}

impl GameStateProvider for SaveProvider {
    fn read(&mut self) -> Result<Option<Snapshot>> {
        let mut files = info_files()?;
        if let Some(slot) = &self.slot {
            files.retain(|(id, _, _)| id == slot);
        }
        let Some((_, path, modified)) = files.into_iter().max_by_key(|(_, _, modified)| *modified)
        else {
            return Ok(None);
        };
        if let Some((cached_path, cached_time, snapshot)) = &self.cache {
            if *cached_path == path && *cached_time == modified {
                return Ok(Some(snapshot.clone()));
            }
        }

        match read_snapshot(&path) {
            Ok(snapshot) => {
                self.cache = Some((path, modified, snapshot.clone()));
                Ok(Some(snapshot))
            }
            // The game may be halfway through writing; keep the last good read.
            Err(error) => match &self.cache {
                Some((cached_path, _, snapshot)) if *cached_path == path => {
                    Ok(Some(snapshot.clone()))
                }
                _ => Err(error),
            },
        }
    }
}

fn read_snapshot(path: &Path) -> Result<Snapshot> {
    let xml = fs::read_to_string(path)?;
    let date =
        parse_date(&xml).ok_or_else(|| AppError::msg("the save file has no readable date"))?;
    Ok(Snapshot {
        source: Source::Save,
        date,
        farm: tag_text(&xml, "farmName"),
        farmer: tag_text(&xml, "name"),
    })
}

pub fn list() -> Result<Vec<SaveSlot>> {
    let mut slots: Vec<SaveSlot> = info_files()?
        .into_iter()
        .map(|(id, path, modified)| {
            let xml = fs::read_to_string(path).unwrap_or_default();
            SaveSlot {
                id,
                farm: tag_text(&xml, "farmName"),
                farmer: tag_text(&xml, "name"),
                date: parse_date(&xml),
                modified: modified
                    .duration_since(UNIX_EPOCH)
                    .map_or(0, |elapsed| elapsed.as_millis() as u64),
            }
        })
        .collect();
    slots.sort_by(|a, b| b.modified.cmp(&a.modified));
    Ok(slots)
}

fn saves_dir() -> Option<PathBuf> {
    Some(config_root()?.join("StardewValley").join("Saves"))
}

fn info_files() -> Result<Vec<(String, PathBuf, SystemTime)>> {
    let Some(dir) = saves_dir().filter(|dir| dir.is_dir()) else {
        return Ok(Vec::new());
    };
    let mut files = Vec::new();
    for entry in fs::read_dir(dir)?.flatten() {
        let path = entry.path().join(INFO_FILE);
        if let Ok(modified) = fs::metadata(&path).and_then(|meta| meta.modified()) {
            files.push((entry.file_name().to_string_lossy().into_owned(), path, modified));
        }
    }
    Ok(files)
}

fn parse_date(xml: &str) -> Option<GameDate> {
    let number = |tag| tag_text(xml, tag)?.parse::<u32>().ok();
    GameDate::new(
        number("yearForSaveGame")?,
        u8::try_from(number("seasonForSaveGame")?).ok()?,
        u8::try_from(number("dayOfMonthForSaveGame")?).ok()?,
    )
    .ok()
}

/// Text of the first `<tag>`. The tags read here are unique or come first in
/// the file, so a full XML parser would add weight without adding accuracy.
fn tag_text(xml: &str, tag: &str) -> Option<String> {
    let (_, rest) = xml.split_once(&format!("<{tag}>"))?;
    let (text, _) = rest.split_once('<')?;
    let text = text
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&amp;", "&");
    (!text.is_empty()).then_some(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    const XML: &str = "<Farmer><name>Ana &amp; Leo</name><farmName>Xique</farmName>\
        <dayOfMonthForSaveGame>13</dayOfMonthForSaveGame><seasonForSaveGame>2</seasonForSaveGame>\
        <yearForSaveGame>1</yearForSaveGame></Farmer>";

    #[test]
    fn reads_date_and_names() {
        assert_eq!(parse_date(XML), Some(GameDate { year: 1, season: 2, day: 13 }));
        assert_eq!(tag_text(XML, "name").as_deref(), Some("Ana & Leo"));
    }

    #[test]
    fn rejects_missing_or_impossible_dates() {
        assert_eq!(parse_date("<Farmer/>"), None);
        assert_eq!(parse_date(&XML.replace(">13<", ">29<")), None);
    }
}
