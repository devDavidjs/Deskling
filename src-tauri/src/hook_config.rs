//! Configuration partagée entre l'app (serveur) et la commande `deskling hook`.
//!
//! Fichier `hook.json` dans le dossier de config de l'utilisateur :
//!   Windows : %APPDATA%\dev.deskling.app\hook.json
//!   macOS   : ~/Library/Application Support/dev.deskling.app/hook.json
//! Il contient le port et un token aléatoire généré au premier lancement.
//! Seul un programme de l'utilisateur pouvant lire ce fichier peut parler à la mascotte.

use std::fs;
use std::path::PathBuf;

/// Port par défaut du serveur local (127.0.0.1 uniquement).
pub const DEFAULT_PORT: u16 = 47821;

#[derive(serde::Serialize, serde::Deserialize, Clone)]
pub struct HookConfig {
    pub port: u16,
    pub token: String,
}

/// Même dossier que celui de Tauri pour cette app (identifiant de tauri.conf.json).
pub fn config_path() -> Option<PathBuf> {
    Some(dirs::config_dir()?.join("dev.deskling.app").join("hook.json"))
}

/// Lit la config sans jamais la créer (utilisé par la commande `deskling hook`).
pub fn read() -> Option<HookConfig> {
    let text = fs::read_to_string(config_path()?).ok()?;
    serde_json::from_str(&text).ok()
}

/// Lit la config, ou la crée avec un nouveau token (utilisé par l'app au démarrage).
pub fn read_or_create() -> Result<HookConfig, String> {
    if let Some(cfg) = read() {
        if cfg.token.len() >= 32 {
            return Ok(cfg);
        }
    }
    // 32 octets aléatoires fournis par l'OS, écrits en hexadécimal (64 caractères).
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    let cfg = HookConfig { port: DEFAULT_PORT, token };

    let path = config_path().ok_or("dossier de configuration introuvable")?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(&cfg).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())?;
    restrict_permissions(&path);
    Ok(cfg)
}

/// macOS/Linux : fichier lisible par l'utilisateur seulement (chmod 600).
/// Windows : le dossier %APPDATA% est déjà privé à l'utilisateur.
#[cfg(unix)]
fn restrict_permissions(path: &std::path::Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
fn restrict_permissions(_path: &std::path::Path) {}
