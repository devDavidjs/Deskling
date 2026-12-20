# Claude Code integration

The mascot follows your Claude Code sessions:
- it **thinks** while Claude is working;
- it **waves** when a session is waiting for your answer or a permission, with a badge like "api · 3 min";
- it **celebrates** when a task finishes;
- **clicking** it brings the waiting session's terminal to the front (Windows, best effort).

## Setup

1. Launch Deskling at least once. It creates `hook.json`, which holds the port and a secret token:
   - Windows: `%APPDATA%\dev.deskling.app\hook.json`
   - macOS: `~/Library/Application Support/dev.deskling.app/hook.json`
2. Print the hooks config, already filled in with the right path:
   - installed app: `deskling hook-config`, or `"C:\…\Deskling\deskling.exe" hook-config` on Windows;
   - development build: `pnpm hooks:config`.
3. Copy the contents of `"hooks"` into `~/.claude/settings.json` so it applies to all your sessions. If you already have a `"hooks"` section, merge the two. Deskling never edits this file itself.

An example with a path to replace: [hooks/claude-code-hooks.example.json](../hooks/claude-code-hooks.example.json).

### Events used

| Claude Code event | Sent to the mascot | Reaction |
|---|---|---|
| `UserPromptSubmit`, `PreToolUse` | `prompt`, `tool` | thinks |
| `PermissionRequest` | `waiting` | waves, badge |
| `Notification` (`idle_prompt`, `elicitation_dialog`, `agent_needs_input`) | `waiting` | waves, badge |
| `Stop` | `stop` | celebrates |
| `SessionEnd` | `end` | removes the session |

`PermissionRequest` fires immediately. The `permission_prompt` notification only arrives after about 6 seconds of waiting, which is why it isn't used.

## Privacy and security

- **What is sent**: the event type, the session ID (an opaque code), the project's **folder name** (can be turned off in Claude Code → "Show project name") and, on Windows, a numeric ID for the terminal window.
- **What is never sent**: your prompt, code, file names, or the transcript path. `deskling hook` reads only the `session_id` and `cwd` fields from what Claude Code passes to it.
- **The server**:
  - listens on `127.0.0.1:47821` only, never on the network;
  - requires the token from `hook.json`;
  - rejects requests coming from a browser (`Origin` and `Host` headers are checked);
  - accepts at most 1 KB per request and a closed list of events.
- **Can be turned off**: Claude Code → "Enable integration".
- **Never slows Claude Code down**:
  - hooks are declared `"async": true`;
  - the command gives up after 300 ms;
  - it **always** exits with code 0, even when the mascot isn't running (measured: about 55 ms in that case, 20 to 40 ms when it's running).

## Limitations

- **Bringing the terminal back**: Windows only for now. Windows may refuse to bring a window to the front; it then flashes it in the taskbar instead. In VS Code's integrated terminal, VS Code comes back, not necessarily the right tab. macOS is planned.
- **Several Deskling instances**: only one can listen on port 47821. The menu then shows "Unavailable: port in use?".
- **Ghost sessions**: a session with no news for 30 minutes is forgotten, for example if Claude Code was killed without firing `SessionEnd`.
