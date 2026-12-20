# Contributing to Deskling

Thanks! The easiest and most welcome contributions are **skins**.

## Submitting a skin

1. Create `skins/<name>/` with `spritesheet.png` and `skin.json` (see [docs/skins.md](docs/skins.md)).
2. Check it: `pnpm skin:validate skins/<name>`.
3. Try it in the app (`pnpm app`, then the *Skin* menu).
4. Open a pull request with a screenshot.

Rules: an **original** creature (no existing character or brand), a transparent background, and you must own the rights to the artwork. The skin is released under the project's MIT license.

## Contributing code

```sh
pnpm install
pnpm app
pnpm test && pnpm typecheck
cd src-tauri && cargo test --lib
```

Before opening a PR:

- `pnpm test`, `pnpm typecheck` and `cargo test --lib` pass.
- The engine (`src/engine/`) stays **pure**: no React, Tauri, DOM, `Date.now` or `Math.random`. The purity test enforces it.
- Tauri calls stay in `src/platform/`.
- Rust code stays short and commented, with per-OS code selected by `#[cfg]`.
- For a visual change, say which OS you saw it working on (Windows, macOS or both).

## What we won't accept

- Any telemetry or outgoing connection.
- Reading keystrokes, prompt contents or code.
- Automatically editing the user's config (Claude Code or anything else).

## Reporting a bug

Include your OS and version, your display scaling (100%, 125%…) and the number of monitors. Those are the most common causes of positioning bugs.
