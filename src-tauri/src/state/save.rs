//! Reads the date from `SaveGameInfo`, and the bundles from the full save beside it.
//!
//! The game only saves overnight, right after the date advances. The latest
//! save therefore holds the day being played. It cannot reveal the time of day,
//! and it is wrong in two cases: another farm was loaded but not slept in yet,
//! or the player is a guest on someone else's farm.

use std::collections::HashMap;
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

/// A Community Center bundle, as this farm has it (they can be remixed).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedBundle {
    /// Room and number, such as `Pantry/0`.
    pub key: String,
    /// Same format as the game's `Data/Bundles`; the frontend parses both.
    pub line: String,
    /// By slot. The game stores more flags than there are items.
    pub donated: Vec<bool>,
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
        let Some((id, path, modified)) = files.into_iter().max_by_key(|(_, _, modified)| *modified)
        else {
            return Ok(None);
        };
        if let Some((cached_path, cached_time, snapshot)) = &self.cache {
            if *cached_path == path && *cached_time == modified {
                return Ok(Some(snapshot.clone()));
            }
        }

        match read_snapshot(&id, &path) {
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

fn read_snapshot(id: &str, path: &Path) -> Result<Snapshot> {
    let xml = fs::read_to_string(path)?;
    let date =
        parse_date(&xml).ok_or_else(|| AppError::msg("the save file has no readable date"))?;
    // The date matters more: without the full save the UI shows standard bundles.
    let save = fs::read_to_string(path.with_file_name(id)).unwrap_or_default();
    Ok(Snapshot {
        source: Source::Save,
        date,
        farm: tag_text(&xml, "farmName"),
        farmer: tag_text(&xml, "name"),
        save_id: Some(id.to_owned()),
        bundles: parse_bundles(&save),
        spouse: parse_spouse(&xml),
        raining: parse_raining(&save),
    })
}

/// Internal name of whoever is married to the player, or shares the house as a
/// roommate. The `spouse` tag alone is not enough: it is also set while engaged.
fn parse_spouse(xml: &str) -> Option<String> {
    let spouse = tag_text(xml, "spouse")?;
    let (_, rest) = section(xml, "friendshipData")?
        .split_once(&format!("<key><string>{spouse}</string></key>"))?;
    (tag_text(rest, "Status")? == "Married").then_some(spouse)
}

/// Whether it rains today in the valley; the island and the desert differ.
fn parse_raining(xml: &str) -> Option<bool> {
    let (_, valley) = section(xml, "locationWeather")?.split_once("<string>Default</string>")?;
    tag_text(valley, "IsRaining")?.parse().ok()
}

fn parse_bundles(xml: &str) -> Vec<SavedBundle> {
    let items = |tag| section(xml, tag).unwrap_or_default().split("<item>").skip(1);
    let donations: HashMap<String, Vec<bool>> = items("bundles")
        .filter_map(|item| {
            let flags = item
                .split("<boolean>")
                .skip(1)
                .map(|flag| flag.starts_with("true"))
                .collect();
            Some((tag_text(item, "int")?, flags))
        })
        .collect();
    items("bundleData")
        .filter_map(|item| {
            let key = tag_text(item, "string")?;
            let line = tag_text(section(item, "value")?, "string")?;
            let number = key.rsplit('/').next()?;
            let donated = donations.get(number).cloned().unwrap_or_default();
            Some(SavedBundle { key, line, donated })
        })
        .collect()
}

/// Everything inside the first `<tag>`.
fn section<'a>(xml: &'a str, tag: &str) -> Option<&'a str> {
    let (_, rest) = xml.split_once(&format!("<{tag}>"))?;
    Some(rest.split_once(&format!("</{tag}>"))?.0)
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
        let id = entry.file_name().to_string_lossy().into_owned();
        let modified = |path: &Path| fs::metadata(path).and_then(|meta| meta.modified()).ok();
        if let Some(info_modified) = modified(&path) {
            // The two files are written one after the other; notice the later one.
            let latest = modified(&path.with_file_name(&id)).map_or(info_modified, |m| m.max(info_modified));
            files.push((id, path, latest));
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
    fn reads_bundles_and_donations() {
        let xml = "<SaveGame><bundles><item><key><int>1</int></key><value><ArrayOfBoolean>\
            <boolean>true</boolean><boolean>false</boolean></ArrayOfBoolean></value></item></bundles>\
            <bundleData><item><key><string>Pantry/1</string></key><value><string>Rare Crops/O 1 1/\
            454 1 0 417 1 0/2/1</string></value></item><item><key><string>Vault/23</string></key>\
            <value><string>2,500g/O 220 3/-1 2500 2500/4</string></value></item></bundleData></SaveGame>";
        let bundles = parse_bundles(xml);
        assert_eq!(bundles.len(), 2);
        assert_eq!(bundles[0].key, "Pantry/1");
        assert_eq!(bundles[0].line, "Rare Crops/O 1 1/454 1 0 417 1 0/2/1");
        assert_eq!(bundles[0].donated, [true, false]);
        assert!(bundles[1].donated.is_empty());
        assert!(parse_bundles("<SaveGame><bundleData>").is_empty());
    }

    #[test]
    fn reads_the_spouse_only_once_married() {
        let xml = |status: &str| {
            format!(
                "<Farmer><friendshipData><item><key><string>Sam</string></key><value><Friendship>\
                <Status>Friendly</Status></Friendship></value></item><item><key><string>Leah</string>\
                </key><value><Friendship><Status>{status}</Status></Friendship></value></item>\
                </friendshipData><spouse>Leah</spouse></Farmer>"
            )
        };
        assert_eq!(parse_spouse(&xml("Married")).as_deref(), Some("Leah"));
        assert_eq!(parse_spouse(&xml("Engaged")), None);
        assert_eq!(parse_spouse("<Farmer/>"), None);
    }

    #[test]
    fn reads_the_weather_of_the_valley() {
        let place = |name: &str, rain: bool| {
            format!("<item><key><string>{name}</string></key><value><IsRaining>{rain}</IsRaining></value></item>")
        };
        let xml = format!(
            "<locationWeather>{}{}</locationWeather>",
            place("Island", false),
            place("Default", true)
        );
        assert_eq!(parse_raining(&xml), Some(true));
        assert_eq!(parse_raining("<SaveGame/>"), None);
    }

    #[test]
    fn rejects_missing_or_impossible_dates() {
        assert_eq!(parse_date("<Farmer/>"), None);
        assert_eq!(parse_date(&XML.replace(">13<", ">29<")), None);
    }
}
