# Deskling

A tiny pixel-art creature that lives on top of your taskbar (Windows) or Dock (macOS). It walks around, sits down, falls asleep when you step away… and it has an actual job:

- **Claude Code copilot**: it thinks while your sessions work, waves when one of them is waiting for your answer (with a badge showing the project name and how long it has been waiting), and celebrates when a task finishes. Clicking it brings the right terminal back to the front (Windows).
- **Break reminders**: after 30 to 90 minutes of continuous activity (configurable), it stretches. Optional 20-20-20 eye rule.
- **Focus timer**: 25 or 50 minutes. It puts its headphones on and stays calm. Counts today's sessions.

![Demo](docs/demo.gif)
<!-- TODO: record docs/demo.gif with `pnpm app:demo`. -->

It hides itself when an app goes fullscreen. Clicks pass through its transparent pixels, so it never gets in the way of what's behind it.

## Install

Download the installer for your OS from [Releases](../../releases).

Builds are **not code-signed** (no paid certificate), so your OS will complain the first time:

- **Windows (SmartScreen)**: "Windows protected your PC" → *More info* → *Run anyway*.
- **macOS (Gatekeeper)**: "cannot verify the developer" → *System Settings → Privacy & Security* → *Open Anyway*. Or, in a terminal:
  ```sh
  xattr -dr com.apple.quarantine /Applications/Deskling.app
  ```

To start it with your computer: right-click menu → *Launch at login*.

## Usage

- **Click**: it jumps for joy (and brings back the waiting terminal, if there is one).
- **Drag and drop**: pick it up and drop it anywhere; it falls back onto the taskbar.
- **Right-click** (or the system tray icon): size, pause, hide, focus, break reminders, skin, Claude Code, language (English/French), quit.

## Connect Claude Code

Deskling listens on `127.0.0.1` only, protected by a token generated on first launch. Claude Code hooks call the `deskling hook <event>` command, which sends **only** the event type, the session ID, the project folder name and the terminal window. Never your prompts or your code. If the mascot isn't running, hooks fail silently (exit code 0, a few dozen milliseconds).

Deskling never edits your Claude Code config. It prints the block for you to paste: run `deskling hook-config` in a terminal (or `pnpm hooks:config` in development), then paste the result into your Claude Code `settings.json`. Details: [docs/claude-code.md](docs/claude-code.md).

## Privacy

- No telemetry, no outgoing connections.
- To detect inactivity, Deskling only reads the **time elapsed** since your last input (`GetLastInputInfo` on Windows, `CGEventSourceSecondsSinceLastEventType` on macOS). It never reads keystrokes and asks for no accessibility permission.
- Preferences stay local (WebView storage).

## Known limitations

- **Click-through on transparent pixels**: there is no per-pixel hit-testing API shared by both OSes. Deskling polls the cursor position (every 100 ms near the mascot, 500 ms farther away) and toggles the window's "ignore mouse" mode. A very fast click right on the edge of the sprite can land on the wrong side.
- **Windows**: clicking the taskbar can briefly bring it above the mascot.
- **macOS**: transparency relies on private macOS APIs (always enabled by Tauri). A macOS update could break it, and the app can't ship on the Mac App Store. Fullscreen detection and bringing the terminal back aren't implemented on macOS yet.

## Skins

A skin is a folder with `spritesheet.png` + `skin.json`. Nothing to compile. Drop it in the folder shown under *Skin → My skins*, then click *Skin → Reload skins*. Full guide: [docs/skins.md](docs/skins.md).

```sh
pnpm skin:validate path/to/my-skin   # check a skin
```

## Development

Requirements: Node ≥ 22.18, pnpm, stable Rust, and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.

```sh
pnpm install
pnpm app          # run in development
pnpm app:demo     # scripted demo that cycles through every animation
pnpm test         # engine tests (Vitest)
pnpm typecheck
cd src-tauri && cargo test --lib
pnpm tauri build  # production build
```

### Releasing

GitHub Actions runs the tests on Windows and macOS on every push (`ci.yml`). To cut a release (`release.yml`):

```sh
# bump "version" in package.json, src-tauri/tauri.conf.json and src-tauri/Cargo.toml
git tag v0.1.0
git push origin v0.1.0
```

The Windows (`.msi`, `.exe`) and macOS (universal `.dmg`) installers are attached to a **draft** release. Nothing is public until you publish the draft on GitHub.

Architecture and conventions: [CLAUDE.md](CLAUDE.md) (in French). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The creature is an original design.
