//! Petit serveur HTTP local qui reçoit les événements des hooks Claude Code.
//!
//! Sécurité :
//! - écoute sur 127.0.0.1 seulement (jamais accessible depuis le réseau) ;
//! - exige `Authorization: Bearer <token>` (token de hook.json) ;
//! - refuse les requêtes venant d'un navigateur (en-tête `Origin`) et vérifie
//!   l'en-tête `Host` (protection contre le « DNS rebinding ») ;
//! - corps limité à 1 Ko, liste fermée d'événements, champs filtrés.
//! On ne reçoit QUE : type d'événement, identifiant de session, nom du dossier,
//! identifiant de fenêtre. Jamais de prompt ni de code.

use std::io::Read;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tiny_http::{Response, Server};

use crate::hook_config;

/// Ce qu'on transmet au TypeScript (événement Tauri « agent-event »).
#[derive(serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AgentEvent {
    pub kind: String,
    pub session_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    /// Identifiant de la fenêtre du terminal (Windows), pour la ramener au premier plan.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window: Option<String>,
}

const KINDS: [&str; 5] = ["prompt", "tool", "waiting", "stop", "end"];
const MAX_BODY: u64 = 1024;

/// État partagé : le serveur en cours, s'il y en a un.
#[derive(Default)]
pub struct ServerState(pub Mutex<Option<Arc<Server>>>);

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerStatus {
    running: bool,
    port: u16,
    error: Option<String>,
}

/// Active ou désactive le serveur (appelé depuis le menu, via le TypeScript).
#[tauri::command]
pub fn set_server_enabled(app: AppHandle, state: tauri::State<'_, ServerState>, enabled: bool) -> ServerStatus {
    let mut current = state.0.lock().unwrap();
    // Arrêt : `unblock` fait sortir la boucle du thread, qui se termine.
    if let Some(server) = current.take() {
        server.unblock();
    }
    let port = hook_config::read().map(|c| c.port).unwrap_or(hook_config::DEFAULT_PORT);
    if !enabled {
        return ServerStatus { running: false, port, error: None };
    }
    let cfg = match hook_config::read_or_create() {
        Ok(c) => c,
        Err(e) => return ServerStatus { running: false, port, error: Some(e) },
    };
    match Server::http(("127.0.0.1", cfg.port)) {
        Ok(server) => {
            let server = Arc::new(server);
            *current = Some(server.clone());
            // Un thread dédié attend les requêtes, sans bloquer l'interface.
            std::thread::spawn(move || serve(server, app, cfg));
            ServerStatus { running: true, port: cfg_port(&current), error: None }
        }
        // Le cas le plus courant : port déjà utilisé (une autre instance ?).
        Err(e) => ServerStatus { running: false, port: cfg.port, error: Some(e.to_string()) },
    }
}

fn cfg_port(current: &Option<Arc<Server>>) -> u16 {
    current
        .as_ref()
        .and_then(|s| s.server_addr().to_ip())
        .map(|a| a.port())
        .unwrap_or(hook_config::DEFAULT_PORT)
}

fn serve(server: Arc<Server>, app: AppHandle, cfg: hook_config::HookConfig) {
    let expected_auth = format!("Bearer {}", cfg.token);
    let allowed_hosts = [format!("127.0.0.1:{}", cfg.port), format!("localhost:{}", cfg.port)];

    for mut request in server.incoming_requests() {
        // `equiv` de tiny_http exige un nom d'en-tête connu à la compilation (`&'static str`).
        let header = |name: &'static str| {
            request
                .headers()
                .iter()
                .find(|h| h.field.equiv(name))
                .map(|h| h.value.as_str().to_string())
        };
        let status = if request.method() != &tiny_http::Method::Post || request.url() != "/event" {
            404
        } else if header("Origin").is_some() {
            403 // une page web essaie de nous parler : refusé
        } else if !header("Host").is_some_and(|h| allowed_hosts.contains(&h)) {
            403
        } else if header("Authorization").as_deref() != Some(expected_auth.as_str()) {
            401
        } else {
            let mut body = String::new();
            let read_ok = request.as_reader().take(MAX_BODY + 1).read_to_string(&mut body).is_ok();
            match parse_event(&body) {
                Some(ev) if read_ok && body.len() as u64 <= MAX_BODY => {
                    let _ = app.emit("agent-event", ev);
                    204
                }
                _ => 400,
            }
        };
        let _ = request.respond(Response::empty(status));
    }
}

/// Valide et nettoie l'événement reçu. Tout ce qui n'est pas attendu est rejeté.
pub fn parse_event(body: &str) -> Option<AgentEvent> {
    let ev: AgentEvent = serde_json::from_str(body).ok()?;
    if !KINDS.contains(&ev.kind.as_str()) {
        return None;
    }
    let id_ok = !ev.session_id.is_empty()
        && ev.session_id.len() <= 128
        && ev.session_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if !id_ok {
        return None;
    }
    // Nom du dossier : 40 caractères max, sans caractères de contrôle.
    let label = ev
        .label
        .map(|l| l.chars().filter(|c| !c.is_control()).take(40).collect::<String>())
        .filter(|l| !l.is_empty());
    let window = ev.window.filter(|w| !w.is_empty() && w.len() <= 20 && w.chars().all(|c| c.is_ascii_digit()));
    Some(AgentEvent { kind: ev.kind, session_id: ev.session_id, label, window })
}

#[cfg(test)]
mod tests {
    use super::parse_event;

    #[test]
    fn accepte_un_evenement_valide() {
        let ev = parse_event(r#"{"kind":"waiting","sessionId":"abc-123","label":"api","window":"12345"}"#).unwrap();
        assert_eq!(ev.kind, "waiting");
        assert_eq!(ev.label.as_deref(), Some("api"));
        assert_eq!(ev.window.as_deref(), Some("12345"));
    }

    #[test]
    fn refuse_les_evenements_inconnus_ou_douteux() {
        assert!(parse_event(r#"{"kind":"rm -rf","sessionId":"a"}"#).is_none());
        assert!(parse_event(r#"{"kind":"stop","sessionId":"../../etc"}"#).is_none());
        assert!(parse_event(r#"{"kind":"stop","sessionId":""}"#).is_none());
        assert!(parse_event("pas du json").is_none());
    }

    #[test]
    fn nettoie_le_libelle_et_la_fenetre() {
        let ev = parse_event(&format!(r#"{{"kind":"stop","sessionId":"a","label":"x\u0007{}","window":"abc"}}"#, "y".repeat(100))).unwrap();
        assert_eq!(ev.label.unwrap().chars().count(), 40);
        assert!(ev.window.is_none());
    }
}
