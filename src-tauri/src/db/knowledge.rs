use std::path::Path;
use std::sync::{Mutex, MutexGuard};

use rusqlite::{params, params_from_iter, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::player::Language;
use crate::error::Result;

const SCHEMA_VERSION: i64 = 1;
/// Bump whenever `resources/seed*.json` changes.
const SEED_VERSION: &str = "3";

fn seed_json(language: Language) -> &'static str {
    match language {
        Language::English => include_str!("../../resources/seed.json"),
        Language::Portuguese => include_str!("../../resources/seed.pt-BR.json"),
    }
}

const SCHEMA: &str = "
DROP TABLE IF EXISTS entries;
DROP TABLE IF EXISTS entries_fts;
DROP TABLE IF EXISTS sprites;
DROP TABLE IF EXISTS meta;
CREATE TABLE entries (
    id          TEXT PRIMARY KEY,
    kind        TEXT NOT NULL,
    name        TEXT NOT NULL,
    subtitle    TEXT NOT NULL,
    description TEXT NOT NULL,
    data        TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX entries_kind ON entries(kind, name);
CREATE VIRTUAL TABLE entries_fts USING fts5(
    id UNINDEXED, name, keywords, description,
    tokenize = 'unicode61 remove_diacritics 2', prefix = '1 2 3'
);
CREATE TABLE sprites (id TEXT PRIMARY KEY, png BLOB NOT NULL);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
";

/// One page of the encyclopedia. `data` depends on `kind`; its shapes are
/// declared once, in `src/lib/types.ts`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub subtitle: String,
    pub description: String,
    pub data: Value,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpriteRef {
    pub texture: String,
    pub index: u32,
    /// Top left corner, for art that is not on a regular grid.
    pub origin: Option<(u32, u32)>,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryInput {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub subtitle: String,
    pub description: String,
    pub keywords: String,
    pub data: Value,
    pub sprite: Option<SpriteRef>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub subtitle: String,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeMeta {
    /// `seed` or `game`.
    pub source: String,
    pub game_version: Option<String>,
    /// Identifies the game files the last import used.
    pub fingerprint: Option<String>,
    /// Language of the names and texts.
    pub language: String,
}

pub struct KnowledgeDb(Mutex<Connection>);

impl KnowledgeDb {
    pub fn open(path: &Path, language: Language) -> Result<Self> {
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        let db = Self(Mutex::new(conn));

        let version: i64 =
            db.conn().query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if version != SCHEMA_VERSION {
            let conn = db.conn();
            conn.execute_batch(SCHEMA)?;
            conn.pragma_update(None, "user_version", SCHEMA_VERSION)?;
        }

        db.refresh_seed(language)?;
        Ok(db)
    }

    /// Loads the bundled data when it is outdated or in another language. Data
    /// imported from the game is richer, so it is never replaced here.
    pub fn refresh_seed(&self, language: Language) -> Result<()> {
        let meta = self.meta()?;
        let seed_version = self.meta_value("seed_version")?;
        let current =
            seed_version.as_deref() == Some(SEED_VERSION) && meta.language == language.code();
        if meta.source == "game" || current {
            return Ok(());
        }
        let entries: Vec<EntryInput> = serde_json::from_str(seed_json(language))?;
        self.replace_all(
            &entries,
            &[],
            &[("source", "seed"), ("seed_version", SEED_VERSION), ("language", language.code())],
        )
    }

    fn conn(&self) -> MutexGuard<'_, Connection> {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Replaces the whole knowledge base in one transaction, so a failed import
    /// leaves the previous one untouched.
    pub fn replace_all(
        &self,
        entries: &[EntryInput],
        sprites: &[(String, Vec<u8>)],
        meta: &[(&str, &str)],
    ) -> Result<()> {
        let mut conn = self.conn();
        let tx = conn.transaction()?;
        tx.execute_batch(
            "DELETE FROM entries; DELETE FROM entries_fts; DELETE FROM sprites; DELETE FROM meta;",
        )?;
        {
            let mut entry_stmt = tx.prepare(
                "INSERT INTO entries (id, kind, name, subtitle, description, data)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            )?;
            let mut fts_stmt = tx.prepare(
                "INSERT INTO entries_fts (id, name, keywords, description) VALUES (?1, ?2, ?3, ?4)",
            )?;
            for e in entries {
                entry_stmt.execute(params![
                    e.id,
                    e.kind,
                    e.name,
                    e.subtitle,
                    e.description,
                    serde_json::to_string(&e.data)?
                ])?;
                fts_stmt.execute(params![e.id, e.name, e.keywords, e.description])?;
            }
            let mut sprite_stmt = tx.prepare("INSERT INTO sprites (id, png) VALUES (?1, ?2)")?;
            for (id, png) in sprites {
                sprite_stmt.execute(params![id, png])?;
            }
            let mut meta_stmt = tx.prepare("INSERT INTO meta (key, value) VALUES (?1, ?2)")?;
            for (key, value) in meta {
                meta_stmt.execute(params![key, value])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    fn meta_value(&self, key: &str) -> Result<Option<String>> {
        Ok(self
            .conn()
            .query_row("SELECT value FROM meta WHERE key = ?1", [key], |row| row.get(0))
            .optional()?)
    }

    pub fn meta(&self) -> Result<KnowledgeMeta> {
        Ok(KnowledgeMeta {
            source: self.meta_value("source")?.unwrap_or_default(),
            game_version: self.meta_value("game_version")?,
            fingerprint: self.meta_value("fingerprint")?,
            // Databases from before there was a choice are in English.
            language: self
                .meta_value("language")?
                .unwrap_or_else(|| Language::English.code().into()),
        })
    }

    pub fn list(&self, kinds: &[String]) -> Result<Vec<Entry>> {
        if kinds.is_empty() {
            return Ok(Vec::new());
        }
        self.select("kind", kinds)
    }

    pub fn get_many(&self, ids: &[String]) -> Result<Vec<Entry>> {
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        self.select("id", ids)
    }

    /// `column` is always one of the literals above, never user input.
    fn select(&self, column: &'static str, values: &[String]) -> Result<Vec<Entry>> {
        let marks = vec!["?"; values.len()].join(",");
        let sql = format!(
            "SELECT id, kind, name, subtitle, description, data FROM entries
             WHERE {column} IN ({marks}) ORDER BY name COLLATE NOCASE"
        );
        let conn = self.conn();
        let mut stmt = conn.prepare_cached(&sql)?;
        let rows = stmt.query_map(params_from_iter(values), read_entry)?;
        rows.map(|row| {
            let (mut entry, data) = row?;
            entry.data = serde_json::from_str(&data)?;
            Ok(entry)
        })
        .collect()
    }

    pub fn search(&self, query: &str, limit: usize) -> Result<Vec<SearchHit>> {
        let Some(expression) = fts_expression(query) else {
            return Ok(Vec::new());
        };
        let conn = self.conn();
        // Name matches outrank keywords, which outrank body text.
        let mut stmt = conn.prepare_cached(
            "SELECT e.id, e.kind, e.name, e.subtitle
             FROM entries_fts f JOIN entries e ON e.id = f.id
             WHERE entries_fts MATCH ?1
             ORDER BY bm25(entries_fts, 0.0, 10.0, 3.0, 1.0), length(e.name)",
        )?;
        let rows = stmt.query_map([expression], |row| {
            Ok(SearchHit {
                id: row.get(0)?,
                kind: row.get(1)?,
                name: row.get(2)?,
                subtitle: row.get(3)?,
            })
        })?;
        let mut hits = rows.collect::<rusqlite::Result<Vec<_>>>()?;
        // An exact or leading name match always comes first, accents aside.
        let wanted = fold(query.trim());
        hits.sort_by_cached_key(|hit| {
            let name = fold(&hit.name);
            (name != wanted, !name.starts_with(&wanted))
        });
        hits.truncate(limit);
        Ok(hits)
    }

    pub fn sprite(&self, id: &str) -> Result<Option<Vec<u8>>> {
        Ok(self
            .conn()
            .prepare_cached("SELECT png FROM sprites WHERE id = ?1")?
            .query_row([id], |row| row.get(0))
            .optional()?)
    }
}

fn read_entry(row: &Row<'_>) -> rusqlite::Result<(Entry, String)> {
    let entry = Entry {
        id: row.get(0)?,
        kind: row.get(1)?,
        name: row.get(2)?,
        subtitle: row.get(3)?,
        description: row.get(4)?,
        data: Value::Null,
    };
    Ok((entry, row.get(5)?))
}

/// Lower case without the accents of the supported languages.
fn fold(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' => 'a',
            'é' | 'ê' => 'e',
            'í' => 'i',
            'ó' | 'ô' | 'õ' => 'o',
            'ú' | 'ü' => 'u',
            'ç' => 'c',
            'ñ' => 'n',
            other => other,
        })
        .collect()
}

/// Turns free text into a prefix query: `egg fest` -> `"egg"* "fest"*`.
/// Quoting every term keeps FTS5 operators typed by the player inert.
fn fts_expression(query: &str) -> Option<String> {
    let terms: Vec<String> = query
        .split(|c: char| !c.is_alphanumeric())
        .filter(|term| !term.is_empty())
        .map(|term| format!("\"{term}\"*"))
        .collect();
    (!terms.is_empty()).then(|| terms.join(" "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fts_expression_neutralises_operators() {
        assert_eq!(fts_expression("egg fest").as_deref(), Some("\"egg\"* \"fest\"*"));
        assert_eq!(fts_expression("a\" OR *").as_deref(), Some("\"a\"* \"OR\"*"));
        assert_eq!(fts_expression("  -- "), None);
    }

    #[test]
    fn seed_loads_and_is_searchable() {
        let db = KnowledgeDb::open(Path::new(":memory:"), Language::English).unwrap();
        assert_eq!(db.meta().unwrap().source, "seed");
        assert_eq!(db.search("abig", 5).unwrap()[0].id, "npc:Abigail");
        assert_eq!(db.search("egg festival", 5).unwrap()[0].id, "event:spring13");
    }

    #[test]
    fn seed_follows_the_language() {
        let db = KnowledgeDb::open(Path::new(":memory:"), Language::Portuguese).unwrap();
        assert_eq!(db.meta().unwrap().language, "pt-BR");
        assert_eq!(db.search("festival do ovo", 5).unwrap()[0].id, "event:spring13");
        // Accents are optional, and English names still find their entry.
        assert_eq!(db.search("chirivia", 5).unwrap()[0].id, "item:(O)24");
        assert_eq!(db.search("abobora", 5).unwrap()[0].name, "Abóbora");
        assert!(db.search("parsnip", 5).unwrap().iter().any(|hit| hit.id == "item:(O)24"));
        db.refresh_seed(Language::English).unwrap();
        assert_eq!(db.search("parsnip", 5).unwrap()[0].name, "Parsnip");
    }
}
