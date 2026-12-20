// Point d'entrée Rust de l'app. Toute la logique de la mascotte vit côté
// TypeScript ; le Rust ne fait que ce que le JS ne peut pas faire.

mod focus;
mod hook_cli;
mod hook_config;
mod server;
mod skins;
mod system;

/// Mode ligne de commande (`deskling hook ...`) : renvoie le code de sortie, ou None
/// si l'app doit démarrer normalement. Appelé par main.rs AVANT toute fenêtre.
pub fn cli() -> Option<i32> {
    hook_cli::run_from_args()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Lancement au démarrage de la session (désactivé par défaut : c'est
        // l'utilisateur qui l'active depuis le menu). Sur macOS, passe par un LaunchAgent.
        .plugin(tauri_plugin_autostart::Builder::new().build())
        // Commandes Rust appelables depuis le JS avec `invoke("nom")`.
        // État partagé : le serveur des hooks (démarré/arrêté depuis le menu).
        .manage(server::ServerState::default())
        .invoke_handler(tauri::generate_handler![
            system::system_state,
            server::set_server_enabled,
            focus::focus_terminal,
            skins::list_user_skins
        ])
        // `setup` s'exécute une fois, avant l'ouverture des fenêtres.
        // `_app` commence par `_` car il n'est utilisé que sur macOS : sans ça,
        // le compilateur signalerait une variable inutilisée sous Windows.
        .setup(|_app| {
            // macOS : politique « Accessory » = pas d'icône dans le Dock ni dans
            // le sélecteur d'apps (Cmd+Tab). Équivalent de `skipTaskbar` sous Windows,
            // qui, lui, est réglé dans tauri.conf.json.
            #[cfg(target_os = "macos")]
            _app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application Tauri");
}
