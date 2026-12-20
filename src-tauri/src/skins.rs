//! Skins personnels : dossiers déposés par l'utilisateur dans
//!   Windows : %APPDATA%\dev.deskling.app\skins\<nom>\{skin.json, spritesheet.png}
//!   macOS   : ~/Library/Application Support/dev.deskling.app/skins/<nom>/…
//! Le Rust se contente de LIRE les fichiers ; la validation est faite côté TypeScript
//! (même code que `pnpm skin:validate`).

use base64::Engine;
use std::fs;
use std::path::PathBuf;

const MAX_JSON: u64 = 64 * 1024; // 64 Ko
const MAX_PNG: u64 = 4 * 1024 * 1024; // 4 Mo

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserSkin {
    /// Nom du dossier.
    id: String,
    /// Contenu brut de skin.json.
    json: String,
    /// spritesheet.png encodé en base64 (le navigateur l'affiche via une URL `data:`).
    png_base64: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserSkins {
    dir: String,
    skins: Vec<UserSkin>,
}

fn skins_dir() -> Option<PathBuf> {
    Some(dirs::config_dir()?.join("dev.deskling.app").join("skins"))
}

/// Lit un fichier seulement s'il ne dépasse pas `max` octets.
fn read_limited(path: &PathBuf, max: u64) -> Option<Vec<u8>> {
    let meta = fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() > max {
        return None;
    }
    fs::read(path).ok()
}

#[tauri::command]
pub fn list_user_skins() -> UserSkins {
    let Some(dir) = skins_dir() else {
        return UserSkins { dir: String::new(), skins: vec![] };
    };
    // Crée le dossier s'il n'existe pas, pour que l'utilisateur sache où déposer ses skins.
    let _ = fs::create_dir_all(&dir);
    let mut skins = vec![];
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let json = read_limited(&path.join("skin.json"), MAX_JSON).and_then(|b| String::from_utf8(b).ok());
            let png = read_limited(&path.join("spritesheet.png"), MAX_PNG);
            if let (Some(json), Some(png)) = (json, png) {
                skins.push(UserSkin {
                    id: entry.file_name().to_string_lossy().into_owned(),
                    json,
                    png_base64: base64::engine::general_purpose::STANDARD.encode(png),
                });
            }
        }
    }
    skins.sort_by(|a, b| a.id.cmp(&b.id));
    UserSkins { dir: dir.to_string_lossy().into_owned(), skins }
}
