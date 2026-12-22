//! Writes the decoded game assets listed in a file (one name per line) as JSON,
//! ready for `tools/build-seed.ts`.
//!
//! cargo run --example dump_assets -- <game folder> <list file> <output.json>

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [game, list, output] = args.as_slice() else {
        return Err("usage: dump_assets <game folder> <list file> <output.json>".into());
    };
    let names: Vec<String> =
        std::fs::read_to_string(list)?.lines().map(str::to_string).collect();
    let decoded = stardew_companion_lib::decode_assets(game.as_ref(), &names)?;
    std::fs::write(output, serde_json::to_string(&decoded)?)?;
    Ok(())
}
