//! Decoder for the subset of the XNB format Stardew Valley 1.6 uses.
//!
//! An XNB file is a header, an (usually LZX-compressed) payload, a list of type
//! readers, and one object. Reference types carry the index of their reader;
//! value types are written raw. Game data classes are serialized field by
//! field with no names, so their layout comes from `schema.json`, generated
//! from `StardewValley.GameData.dll`.

use std::collections::HashMap;
use std::sync::LazyLock;

use lzxd::{Lzxd, WindowSize, MAX_CHUNK_SIZE};
use serde::Deserialize;
use serde_json::{json, Map, Value};

type Result<T> = std::result::Result<T, String>;

const HEADER_LEN: usize = 10;
const FLAG_LZX: u8 = 0x80;
const FLAG_LZ4: u8 = 0x40;

#[derive(Deserialize)]
#[serde(untagged)]
enum TypeSchema {
    Enum {
        #[serde(rename = "enum")]
        members: HashMap<String, i64>,
    },
    Class {
        fields: Vec<(String, String)>,
        #[serde(rename = "valueType")]
        value_type: bool,
    },
}

static SCHEMA: LazyLock<HashMap<String, TypeSchema>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("schema.json")).expect("bundled schema.json is valid")
});

pub struct Texture {
    pub width: u32,
    pub height: u32,
    /// Premultiplied RGBA, as stored by the game.
    pub rgba: Vec<u8>,
}

pub enum Asset {
    Data(Value),
    Texture(Texture),
}

pub struct DecodedFile {
    pub asset: Asset,
    /// Version of the game assembly that wrote the file, when it names one.
    pub game_version: Option<String>,
}

pub fn decode(file: &[u8]) -> Result<DecodedFile> {
    let payload = unpack(file)?;
    let mut reader = Reader { data: &payload, pos: 0, readers: Vec::new() };

    let mut game_version = None;
    for _ in 0..reader.read_7bit()? {
        let name = reader.read_string()?;
        if game_version.is_none() {
            game_version = assembly_version(&name);
        }
        reader.readers.push(TypeName::parse(&name));
        reader.read_i32()?; // reader version
    }
    if reader.read_7bit()? != 0 {
        return Err("shared resources are not supported".into());
    }

    let asset = if reader.peek_reader()?.short() == "Texture2DReader" {
        reader.read_7bit()?;
        Asset::Texture(reader.read_texture()?)
    } else {
        Asset::Data(reader.read_object()?)
    };
    Ok(DecodedFile { asset, game_version })
}

fn assembly_version(reader_name: &str) -> Option<String> {
    let (_, rest) = reader_name.split_once("StardewValley.GameData, Version=")?;
    let full = rest.split(',').next()?;
    // 1.6.15.24356 -> 1.6.15
    Some(full.splitn(4, '.').take(3).collect::<Vec<_>>().join("."))
}

fn unpack(file: &[u8]) -> Result<Vec<u8>> {
    if file.len() < HEADER_LEN + 4 || &file[..3] != b"XNB" {
        return Err("not an XNB file".into());
    }
    let flags = file[5];
    if flags & FLAG_LZ4 != 0 {
        return Err("LZ4-compressed XNB files are not supported".into());
    }
    if flags & FLAG_LZX == 0 {
        return Ok(file[HEADER_LEN..].to_vec());
    }

    let size = u32::from_le_bytes([file[10], file[11], file[12], file[13]]) as usize;
    let mut input = &file[HEADER_LEN + 4..];
    let mut output = Vec::with_capacity(size);
    let mut decoder = Lzxd::new(WindowSize::KB64);
    // Each block is prefixed with its compressed size, and by its decompressed
    // size too when that is not the default 32 KiB.
    while output.len() < size {
        let (frame_len, block_len, header) = match input {
            [0xFF, f1, f0, b1, b0, ..] => {
                (u16::from_be_bytes([*f1, *f0]) as usize, u16::from_be_bytes([*b1, *b0]) as usize, 5)
            }
            [b1, b0, ..] => (MAX_CHUNK_SIZE, u16::from_be_bytes([*b1, *b0]) as usize, 2),
            _ => return Err("compressed data ended early".into()),
        };
        if frame_len == 0 || block_len == 0 {
            break;
        }
        let block = input
            .get(header..header + block_len)
            .ok_or("compressed block is truncated")?;
        let wanted = frame_len.min(size - output.len());
        output.extend_from_slice(
            decoder.decompress_next(block, wanted).map_err(|e| e.to_string())?,
        );
        input = &input[header + block_len..];
    }
    if output.len() != size {
        return Err(format!("expected {size} bytes, decompressed {}", output.len()));
    }
    Ok(output)
}

/// A .NET type name split into its base name and generic arguments, in either
/// spelling: ``Foo`1[[Bar, asm]]`` (XNB files) or `Foo<Bar>` (`schema.json`).
#[derive(Clone, Debug, PartialEq)]
struct TypeName {
    base: String,
    args: Vec<String>,
}

impl TypeName {
    fn parse(name: &str) -> Self {
        let name = name.trim();
        if let Some(open) = name.find('<').filter(|_| name.ends_with('>')) {
            // schema.json only needs the argument of Nullable<T> here.
            return Self {
                base: name[..open].to_string(),
                args: vec![name[open + 1..name.len() - 1].to_string()],
            };
        }
        let base_end = name.find(['[', ',']).unwrap_or(name.len());
        let mut base = name[..base_end].trim().to_string();
        let mut args = Vec::new();
        let rest = &name[base_end..];
        if rest.starts_with("[]") {
            base.push_str("[]");
        } else if rest.starts_with("[[") {
            let (mut depth, mut start) = (0, 0);
            for (i, c) in rest.char_indices() {
                match c {
                    '[' => {
                        depth += 1;
                        if depth == 2 {
                            start = i + 1;
                        }
                    }
                    ']' => {
                        if depth == 2 {
                            args.push(rest[start..i].to_string());
                        }
                        depth -= 1;
                        if depth == 0 {
                            break;
                        }
                    }
                    _ => {}
                }
            }
        }
        Self { base: base.replacen("StardewValley.GameData.", "", 1), args }
    }

    fn short(&self) -> &str {
        let last = self.base.rsplit('.').next().unwrap_or(&self.base);
        last.split('`').next().unwrap_or(last)
    }

    fn is_nullable(&self) -> bool {
        self.short() == "Nullable"
    }

    /// Value types are stored inline; everything else is prefixed by a reader index.
    fn is_value_type(&self) -> bool {
        if self.base.ends_with("[]") {
            return false;
        }
        if self.is_nullable() || self.base.starts_with("Microsoft.Xna.Framework.") {
            return true;
        }
        match SCHEMA.get(&self.base) {
            Some(TypeSchema::Enum { .. }) => true,
            Some(TypeSchema::Class { value_type, .. }) => *value_type,
            None => matches!(
                self.base.as_str(),
                "System.Int32" | "System.Boolean" | "System.Single" | "System.Double"
            ),
        }
    }
}

struct Reader<'a> {
    data: &'a [u8],
    pos: usize,
    readers: Vec<TypeName>,
}

impl Reader<'_> {
    fn bytes(&mut self, len: usize) -> Result<&[u8]> {
        let end = self.pos.checked_add(len).ok_or("length overflow")?;
        let slice = self.data.get(self.pos..end).ok_or("unexpected end of data")?;
        self.pos = end;
        Ok(slice)
    }

    fn array<const N: usize>(&mut self) -> Result<[u8; N]> {
        let mut out = [0; N];
        out.copy_from_slice(self.bytes(N)?);
        Ok(out)
    }

    fn read_i32(&mut self) -> Result<i32> {
        Ok(i32::from_le_bytes(self.array()?))
    }

    fn read_f32(&mut self) -> Result<f32> {
        Ok(f32::from_le_bytes(self.array()?))
    }

    fn read_bool(&mut self) -> Result<bool> {
        Ok(self.array::<1>()?[0] != 0)
    }

    fn read_len(&mut self) -> Result<usize> {
        usize::try_from(self.read_i32()?).map_err(|_| "negative length".to_string())
    }

    fn read_7bit(&mut self) -> Result<usize> {
        let mut value = 0usize;
        for shift in (0..35).step_by(7) {
            let byte = self.array::<1>()?[0];
            value |= ((byte & 0x7F) as usize) << shift;
            if byte & 0x80 == 0 {
                return Ok(value);
            }
        }
        Err("malformed variable-length integer".into())
    }

    fn read_string(&mut self) -> Result<String> {
        let len = self.read_7bit()?;
        String::from_utf8(self.bytes(len)?.to_vec()).map_err(|e| e.to_string())
    }

    fn peek_reader(&mut self) -> Result<TypeName> {
        let start = self.pos;
        let index = self.read_7bit()?;
        self.pos = start;
        self.reader_at(index)
    }

    fn reader_at(&self, index: usize) -> Result<TypeName> {
        index
            .checked_sub(1)
            .and_then(|i| self.readers.get(i))
            .cloned()
            .ok_or_else(|| format!("unknown type reader {index}"))
    }

    fn read_object(&mut self) -> Result<Value> {
        let index = self.read_7bit()?;
        if index == 0 {
            return Ok(Value::Null);
        }
        let reader = self.reader_at(index)?;
        match reader.short() {
            "StringReader" => Ok(Value::String(self.read_string()?)),
            "Int32Reader" => Ok(self.read_i32()?.into()),
            "BooleanReader" => Ok(self.read_bool()?.into()),
            "ListReader" | "ArrayReader" => {
                let element = TypeName::parse(arg(&reader, 0)?);
                (0..self.read_len()?).map(|_| self.read_element(&element)).collect()
            }
            "DictionaryReader" => {
                let key_type = TypeName::parse(arg(&reader, 0)?);
                let value_type = TypeName::parse(arg(&reader, 1)?);
                let mut map = Map::new();
                for _ in 0..self.read_len()? {
                    let key = match self.read_element(&key_type)? {
                        Value::String(text) => text,
                        other => other.to_string(),
                    };
                    map.insert(key, self.read_element(&value_type)?);
                }
                Ok(Value::Object(map))
            }
            "ReflectiveReader" => self.read_fields(&TypeName::parse(arg(&reader, 0)?).base),
            other => Err(format!("unsupported type reader {other}")),
        }
    }

    fn read_element(&mut self, ty: &TypeName) -> Result<Value> {
        if ty.is_value_type() {
            self.read_value(ty)
        } else {
            self.read_object()
        }
    }

    fn read_value(&mut self, ty: &TypeName) -> Result<Value> {
        if ty.is_nullable() {
            return if self.read_bool()? {
                self.read_value(&TypeName::parse(arg(ty, 0)?))
            } else {
                Ok(Value::Null)
            };
        }
        match ty.base.as_str() {
            "System.Int32" => Ok(self.read_i32()?.into()),
            "System.Boolean" => Ok(self.read_bool()?.into()),
            "System.Single" => Ok(json!(self.read_f32()?)),
            "System.Double" => Ok(json!(f64::from_le_bytes(self.array()?))),
            "Microsoft.Xna.Framework.Point" => Ok(json!([self.read_i32()?, self.read_i32()?])),
            "Microsoft.Xna.Framework.Vector2" => Ok(json!([self.read_f32()?, self.read_f32()?])),
            "Microsoft.Xna.Framework.Rectangle" => Ok(json!([
                self.read_i32()?,
                self.read_i32()?,
                self.read_i32()?,
                self.read_i32()?
            ])),
            base => match SCHEMA.get(base) {
                Some(TypeSchema::Enum { members }) => {
                    let raw = i64::from(self.read_i32()?);
                    let name = members.iter().find(|(_, value)| **value == raw);
                    Ok(name.map_or_else(|| raw.into(), |(name, _)| name.as_str().into()))
                }
                Some(TypeSchema::Class { .. }) => self.read_fields(base),
                None => Err(format!("unknown value type {base}")),
            },
        }
    }

    fn read_fields(&mut self, class: &str) -> Result<Value> {
        let Some(TypeSchema::Class { fields, .. }) = SCHEMA.get(class) else {
            return Err(format!("unknown class {class}"));
        };
        let mut map = Map::new();
        for (name, ty) in fields {
            let value = self
                .read_element(&TypeName::parse(ty))
                .map_err(|e| format!("{class}.{name}: {e}"))?;
            map.insert(name.clone(), value);
        }
        Ok(Value::Object(map))
    }

    fn read_texture(&mut self) -> Result<Texture> {
        let format = self.read_i32()?;
        if format != 0 {
            return Err(format!("unsupported texture format {format}"));
        }
        let (width, height) = (self.read_len()?, self.read_len()?);
        let mip_levels = self.read_i32()?;
        let size = self.read_len()?;
        if mip_levels < 1 || width.checked_mul(height).and_then(|n| n.checked_mul(4)) != Some(size) {
            return Err("texture size does not match its data".into());
        }
        let rgba = self.bytes(size)?.to_vec();
        Ok(Texture { width: width as u32, height: height as u32, rgba })
    }
}

fn arg(ty: &TypeName, index: usize) -> Result<&str> {
    ty.args
        .get(index)
        .map(String::as_str)
        .ok_or_else(|| format!("{} is missing a type argument", ty.base))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_generic_reader_names() {
        let ty = TypeName::parse(
            "Microsoft.Xna.Framework.Content.DictionaryReader`2[[System.String, mscorlib],[StardewValley.GameData.Objects.ObjectData, StardewValley.GameData]]",
        );
        assert_eq!(ty.short(), "DictionaryReader");
        assert_eq!(TypeName::parse(&ty.args[0]).base, "System.String");
        assert_eq!(TypeName::parse(&ty.args[1]).base, "Objects.ObjectData");
    }

    #[test]
    fn arrays_of_value_types_are_references() {
        assert!(TypeName::parse("System.Int32").is_value_type());
        assert!(!TypeName::parse("System.Int32[], mscorlib").is_value_type());
        assert!(TypeName::parse("Nullable<StardewValley.Season>").is_value_type());
        assert!(!TypeName::parse("List<System.Int32>").is_value_type());
    }

    #[test]
    fn decodes_an_uncompressed_dictionary() {
        let name = "Microsoft.Xna.Framework.Content.DictionaryReader`2[[System.Int32, mscorlib],[System.Int32, mscorlib]]";
        let mut file = b"XNBw\x05\x01\0\0\0\0".to_vec();
        file.push(1);
        file.push(name.len() as u8); // < 128, so one length byte is enough
        file.extend_from_slice(name.as_bytes());
        file.extend_from_slice(&0i32.to_le_bytes());
        file.push(0); // shared resources
        file.push(1); // reader index
        for n in [1i32, 7, 9] {
            file.extend_from_slice(&n.to_le_bytes());
        }
        let Asset::Data(value) = decode(&file).unwrap().asset else { panic!("expected data") };
        assert_eq!(value, json!({ "7": 9 }));
    }

    #[test]
    fn extracts_the_game_version() {
        assert_eq!(
            assembly_version("X[[A, StardewValley.GameData, Version=1.6.15.24356, Culture=neutral]]")
                .as_deref(),
            Some("1.6.15")
        );
    }
}
