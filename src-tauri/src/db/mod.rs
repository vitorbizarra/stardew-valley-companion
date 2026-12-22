//! Two databases, on purpose: `knowledge.db` is disposable and rebuilt from the
//! seed or the game files; `player.db` holds what the player would miss.

mod knowledge;
mod player;

pub use knowledge::{Entry, EntryInput, KnowledgeDb, KnowledgeMeta, SearchHit, SpriteRef};
pub use player::{Language, PlayerDb, PlayerKey, Settings, SourceMode};
