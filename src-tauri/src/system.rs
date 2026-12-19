//! Lecture de l'état du système, exposée au TypeScript par une commande Tauri.
//!
//! Deux infos seulement :
//! - la DURÉE depuis la dernière entrée clavier/souris (jamais les touches elles-mêmes) ;
//! - « une app est-elle en plein écran ? », pour masquer la mascotte.
//!
//! Chaque OS a sa propre implémentation, choisie à la compilation par `#[cfg(...)]` :
//! le code Windows n'est même pas compilé sur macOS, et inversement.

/// Ce que reçoit le TypeScript. `serde::Serialize` le convertit automatiquement en JSON,
/// et `rename_all = "camelCase"` donne `idleSeconds` / `fullscreen` côté JS.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemState {
    idle_seconds: f64,
    fullscreen: bool,
}

/// Commande appelée depuis le JS avec `invoke("system_state")`, environ une fois par seconde.
#[tauri::command]
pub fn system_state() -> SystemState {
    SystemState {
        idle_seconds: idle_seconds(),
        fullscreen: fullscreen_app(),
    }
}

// ---------------------------------------------------------------- Windows ---

#[cfg(windows)]
fn idle_seconds() -> f64 {
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

    // L'API Win32 remplit une structure dont on doit d'abord indiquer la taille.
    let mut info = LASTINPUTINFO {
        cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    // `unsafe` : appel d'une fonction C de Windows. On lui passe un pointeur
    // vers `info`, valide pendant tout l'appel : c'est sûr.
    let ok = unsafe { GetLastInputInfo(&mut info) };
    if ok == 0 {
        return 0.0; // échec : on fait comme si l'utilisateur était actif
    }
    // dwTime et GetTickCount sont en millisecondes depuis le démarrage du PC.
    // `wrapping_sub` gère le retour à zéro du compteur (tous les ~49 jours).
    let now = unsafe { GetTickCount() };
    now.wrapping_sub(info.dwTime) as f64 / 1000.0
}

#[cfg(windows)]
fn fullscreen_app() -> bool {
    use windows_sys::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    // Windows sait déjà si une app est en plein écran (il s'en sert pour
    // retenir ses propres notifications) : on lui pose la même question.
    let mut state = 0;
    let hr = unsafe { SHQueryUserNotificationState(&mut state) };
    hr >= 0 && (state == QUNS_BUSY || state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_PRESENTATION_MODE)
}

// ------------------------------------------------------------------ macOS ---

#[cfg(target_os = "macos")]
fn idle_seconds() -> f64 {
    // Déclaration directe de la fonction C du framework CoreGraphics (pas de crate en plus).
    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGEventSourceSecondsSinceLastEventType(source_state: i32, event_type: u32) -> f64;
    }
    const COMBINED_SESSION_STATE: i32 = 0; // kCGEventSourceStateCombinedSessionState
    const ANY_INPUT_EVENT: u32 = u32::MAX; // kCGAnyInputEventType
    // Ne demande AUCUNE permission d'accessibilité : on lit une durée, pas des événements.
    unsafe { CGEventSourceSecondsSinceLastEventType(COMBINED_SESSION_STATE, ANY_INPUT_EVENT) }
}

#[cfg(target_os = "macos")]
fn fullscreen_app() -> bool {
    // Sur macOS, une app en plein écran vit dans son propre « Space ». Notre fenêtre
    // n'est pas marquée « auxiliaire plein écran », elle ne devrait donc pas y apparaître
    // d'elle-même. À VÉRIFIER sur un Mac avant d'ajouter une vraie détection.
    false
}

// ------------------------------------------------------- autres systèmes ---

#[cfg(not(any(windows, target_os = "macos")))]
fn idle_seconds() -> f64 {
    0.0
}

#[cfg(not(any(windows, target_os = "macos")))]
fn fullscreen_app() -> bool {
    false
}
