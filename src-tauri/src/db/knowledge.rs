use std::path::Path;
use std::sync::{Mutex, MutexGuard};

use rusqlite::{params, params_from_iter, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::Result;

const SCHEMA_VERSION: i64 = 1;
/// Bump whenever `resources/seed.json` changes.
const SEED_VERSION: &str = "1";
const SEED_JSON: &str = include_str!("../../resources/seed.json");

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
}

pub struct KnowledgeDb(Mutex<Connection>);

impl KnowledgeDb {
    pub fn open(path: &Path) -> Result<Self> {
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

        let meta = db.meta()?;
        let seed_version = db.meta_value("seed_version")?;
        if meta.source != "game" && seed_version.as_deref() != Some(SEED_VERSION) {
            let entries: Vec<EntryInput> = serde_json::from_str(SEED_JSON)?;
            db.replace_all(&entries, &[], &[("source", "seed"), ("seed_version", SEED_VERSION)])?;
        }
        Ok(db)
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

    pub fn search(&self, query: &str, limit: u32) -> Result<Vec<SearchHit>> {
        let Some(expression) = fts_expression(query) else {
            return Ok(Vec::new());
        };
        let conn = self.conn();
        // Name matches outrank keywords, which outrank body text. An exact or
        // leading name match always comes first.
        let mut stmt = conn.prepare_cached(
            "SELECT e.id, e.kind, e.name, e.subtitle
             FROM entries_fts f JOIN entries e ON e.id = f.id
             WHERE entries_fts MATCH ?1
             ORDER BY lower(e.name) = lower(?2) DESC,
                      instr(lower(e.name), lower(?2)) = 1 DESC,
                      bm25(entries_fts, 0.0, 10.0, 3.0, 1.0),
                      length(e.name)
             LIMIT ?3",
        )?;
        let rows = stmt.query_map(params![expression, query.trim(), limit], |row| {
            Ok(SearchHit {
                id: row.get(0)?,
                kind: row.get(1)?,
                name: row.get(2)?,
                subtitle: row.get(3)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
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
        let db = KnowledgeDb::open(Path::new(":memory:")).unwrap();
        assert_eq!(db.meta().unwrap().source, "seed");
        assert_eq!(db.search("abig", 5).unwrap()[0].id, "npc:Abigail");
        assert_eq!(db.search("egg festival", 5).unwrap()[0].id, "event:spring13");
    }
}
