//! Turns the player's game files into JSON and sprites. Shaping that JSON into
//! encyclopedia entries happens in `src/import/transform.ts`, which also
//! produces the bundled seed, so there is a single implementation of it.

use std::collections::HashMap;
use std::fs;
use std::panic::catch_unwind;
use std::path::{Component, Path, PathBuf};

use serde::Serialize;
use serde_json::Value;

use super::install::content_dir;
use super::xnb::{self, Asset, DecodedFile, Texture};
use crate::db::{EntryInput, SpriteRef};
use crate::error::{AppError, Result};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DecodedAssets {
    /// Asset name -> decoded JSON, or null when the game has no such file.
    pub assets: HashMap<String, Value>,
    pub game_version: Option<String>,
}

pub fn decode_assets(game: &Path, names: &[String]) -> Result<DecodedAssets> {
    let mut out = DecodedAssets { assets: HashMap::new(), game_version: None };
    for name in names {
        let value = match load(game, name)? {
            None => Value::Null,
            Some(DecodedFile { asset: Asset::Data(value), game_version }) => {
                out.game_version = out.game_version.take().or(game_version);
                value
            }
            Some(_) => return Err(asset_error(name, "expected data, found a texture")),
        };
        out.assets.insert(name.clone(), value);
    }
    Ok(out)
}

/// Cuts every entry's sprite out of its sheet and encodes it as PNG.
pub fn build_sprites(game: &Path, entries: &[EntryInput]) -> Result<Vec<(String, Vec<u8>)>> {
    let mut sheets: HashMap<&str, Option<Texture>> = HashMap::new();
    let mut sprites = Vec::new();
    for entry in entries {
        let Some(sprite) = &entry.sprite else { continue };
        if !sheets.contains_key(sprite.texture.as_str()) {
            let texture = match load(game, &sprite.texture)? {
                Some(DecodedFile { asset: Asset::Texture(texture), .. }) => Some(texture),
                _ => None,
            };
            sheets.insert(&sprite.texture, texture);
        }
        // Entries without art fall back to an icon in the UI.
        if let Some(Some(sheet)) = sheets.get(sprite.texture.as_str()) {
            if let Some(rgba) = crop(sheet, sprite) {
                let png = encode_png(sprite.width, sprite.height, &rgba)
                    .map_err(|e| asset_error(&sprite.texture, e))?;
                sprites.push((entry.id.clone(), png));
            }
        }
    }
    Ok(sprites)
}

fn load(game: &Path, name: &str) -> Result<Option<DecodedFile>> {
    let relative = PathBuf::from(format!("{}.xnb", name.replace('\\', "/")));
    if !relative.components().all(|part| matches!(part, Component::Normal(_))) {
        return Err(asset_error(name, "invalid asset name"));
    }
    let path = content_dir(game).join(relative);
    if !path.is_file() {
        return Ok(None);
    }
    let bytes = fs::read(path)?;
    // The LZX decoder asserts on some malformed input; a damaged game file
    // should fail the import, not the application.
    catch_unwind(|| xnb::decode(&bytes))
        .unwrap_or_else(|_| Err("the file is damaged".into()))
        .map(Some)
        .map_err(|reason| asset_error(name, reason))
}

fn asset_error(asset: &str, reason: impl ToString) -> AppError {
    AppError::Asset { asset: asset.to_string(), reason: reason.to_string() }
}

fn crop(sheet: &Texture, sprite: &SpriteRef) -> Option<Vec<u8>> {
    let (left, top) = match sprite.origin {
        Some(origin) => origin,
        None => {
            let columns = sheet.width.checked_div(sprite.width).filter(|n| *n > 0)?;
            ((sprite.index % columns) * sprite.width, (sprite.index / columns) * sprite.height)
        }
    };
    if left + sprite.width > sheet.width || top + sprite.height > sheet.height {
        return None;
    }
    let mut out = Vec::with_capacity((sprite.width * sprite.height * 4) as usize);
    for y in top..top + sprite.height {
        let start = ((y * sheet.width + left) * 4) as usize;
        out.extend_from_slice(&sheet.rgba[start..start + (sprite.width * 4) as usize]);
    }
    // The game stores premultiplied alpha; PNG wants it straight.
    for pixel in out.chunks_exact_mut(4) {
        let alpha = u32::from(pixel[3]);
        if alpha != 0 && alpha != 255 {
            for channel in &mut pixel[..3] {
                *channel = (u32::from(*channel) * 255 / alpha).min(255) as u8;
            }
        }
    }
    Some(out)
}

fn encode_png(width: u32, height: u32, rgba: &[u8]) -> std::result::Result<Vec<u8>, png::EncodingError> {
    let mut out = Vec::new();
    let mut encoder = png::Encoder::new(&mut out, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header()?;
    writer.write_image_data(rgba)?;
    writer.finish()?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crops_by_index_and_unpremultiplies() {
        // 2x1 sheet of 1x1 sprites; the second is 50% alpha, premultiplied.
        let sheet = Texture { width: 2, height: 1, rgba: vec![1, 2, 3, 255, 64, 0, 0, 128] };
        let sprite =
            |index| SpriteRef { texture: String::new(), index, origin: None, width: 1, height: 1 };
        assert_eq!(crop(&sheet, &sprite(0)), Some(vec![1, 2, 3, 255]));
        assert_eq!(crop(&sheet, &sprite(1)), Some(vec![127, 0, 0, 128]));
        assert_eq!(crop(&sheet, &sprite(2)), None);
        let at = |origin| SpriteRef { origin: Some(origin), ..sprite(0) };
        assert_eq!(crop(&sheet, &at((1, 0))), Some(vec![127, 0, 0, 128]));
        assert_eq!(crop(&sheet, &at((2, 0))), None);
    }

    #[test]
    fn rejects_paths_outside_the_content_folder() {
        assert!(load(Path::new("."), "../secrets").is_err());
    }
}
