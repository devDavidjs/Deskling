//! Mode « ligne de commande » du binaire, utilisé par les hooks Claude Code :
//!
//!   deskling hook <prompt|tool|waiting|stop|end>
//!   deskling hook-config        (affiche la config de hooks prête à copier)
//!
//! Règles d'or du mode hook :
//! - termine TOUJOURS avec le code 0, même si la mascotte est fermée ;
//! - ne bloque jamais Claude Code (délais de 300 ms, et le hook est déclaré `async`) ;
//! - du JSON que Claude Code envoie sur l'entrée standard, ne garde QUE `session_id`
//!   et le nom du dossier (`cwd`) : le prompt et le code ne sont jamais lus ni transmis.

use std::io::{IsTerminal, Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

use crate::hook_config;

const TIMEOUT: Duration = Duration::from_millis(300);
const MAX_STDIN: u64 = 4 * 1024 * 1024;

/// Seuls champs extraits de l'entrée du hook. `serde` ignore tous les autres.
#[derive(serde::Deserialize, Default)]
struct HookInput {
    session_id: Option<String>,
    cwd: Option<String>,
}

/// Renvoie `Some(code de sortie)` si le binaire a été lancé en mode commande.
pub fn run_from_args() -> Option<i32> {
    let args: Vec<String> = std::env::args().collect();
    match args.get(1).map(String::as_str) {
        Some("hook") => {
            if let Some(kind) = args.get(2) {
                send_event(kind);
            }
            Some(0) // toujours 0 : ne jamais faire échouer Claude Code
        }
        Some("hook-config") => {
            attach_parent_console();
            println!("{}", hooks_snippet());
            Some(0)
        }
        _ => None,
    }
}

fn send_event(kind: &str) {
    // Pas d'entrée standard si lancé à la main dans un terminal : on ne l'attend pas.
    let mut input = String::new();
    if !std::io::stdin().is_terminal() {
        let _ = std::io::stdin().take(MAX_STDIN).read_to_string(&mut input);
    }
    let parsed: HookInput = serde_json::from_str(&input).unwrap_or_default();
    let session_id = parsed.session_id.unwrap_or_else(|| "manual".into());
    let label = parsed
        .cwd
        .as_deref()
        .and_then(|c| std::path::Path::new(c).file_name())
        .map(|n| n.to_string_lossy().into_owned());

    let Some(cfg) = hook_config::read() else { return }; // mascotte jamais lancée
    let body = serde_json::json!({
        "kind": kind,
        "sessionId": session_id,
        "label": label,
        "window": crate::focus::terminal_window_of_ancestors(),
    })
    .to_string();
    let _ = post(cfg.port, &cfg.token, &body);
}

/// Requête HTTP minimale écrite à la main (évite une grosse dépendance).
fn post(port: u16, token: &str, body: &str) -> std::io::Result<()> {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream = TcpStream::connect_timeout(&addr, TIMEOUT)?; // échoue vite si la mascotte est fermée
    stream.set_write_timeout(Some(TIMEOUT))?;
    stream.set_read_timeout(Some(TIMEOUT))?;
    let request = format!(
        "POST /event HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAuthorization: Bearer {token}\r\n\
         Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    stream.write_all(request.as_bytes())?;
    let mut reply = [0u8; 64];
    let _ = stream.read(&mut reply); // on attend juste l'accusé de réception
    Ok(())
}

/// Config de hooks à coller dans ~/.claude/settings.json (forme « exécutable + args » :
/// pas de shell, donc identique sous Windows et macOS).
pub fn hooks_snippet() -> String {
    let exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|_| "deskling".into());
    let hook = |kind: &str| serde_json::json!({ "type": "command", "command": exe, "args": ["hook", kind], "async": true, "timeout": 5 });
    let group = |kind: &str| serde_json::json!([{ "hooks": [hook(kind)] }]);
    let config = serde_json::json!({
        "hooks": {
            "UserPromptSubmit": group("prompt"),
            "PreToolUse": group("tool"),
            "PermissionRequest": group("waiting"),
            "Notification": [{ "matcher": "idle_prompt|elicitation_dialog|agent_needs_input", "hooks": [hook("waiting")] }],
            "Stop": group("stop"),
            "SessionEnd": group("end"),
        }
    });
    serde_json::to_string_pretty(&config).unwrap_or_default()
}

/// Windows, build de production : l'app n'a pas de console (pas de fenêtre noire au
/// lancement). Pour que `deskling hook-config` puisse quand même afficher du texte dans
/// le terminal qui l'a lancée, on s'attache à la console de ce terminal.
#[cfg(windows)]
fn attach_parent_console() {
    use windows_sys::Win32::System::Console::{AttachConsole, ATTACH_PARENT_PROCESS};
    unsafe {
        AttachConsole(ATTACH_PARENT_PROCESS);
    }
}

#[cfg(not(windows))]
fn attach_parent_console() {}
