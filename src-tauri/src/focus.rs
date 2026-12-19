//! « Clic sur la mascotte → ramener le terminal de la session qui attend. »
//! Fonctionne au mieux, sans garantie (limites de chaque OS décrites dans les docs).
//!
//! 1. Dans le hook (`deskling hook ...`), on remonte la chaîne des processus parents
//!    (hook ← Claude Code ← shell ← terminal) jusqu'au premier qui possède une fenêtre
//!    visible : c'est la fenêtre du terminal (Windows Terminal, VS Code…).
//! 2. Au clic, l'app demande à Windows de mettre cette fenêtre au premier plan.
//!    Windows l'autorise parce que l'utilisateur vient de cliquer sur NOTRE fenêtre.

#[cfg(windows)]
mod win {
    use windows_sys::Win32::Foundation::{CloseHandle, HWND, INVALID_HANDLE_VALUE, LPARAM};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindow, GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, SetForegroundWindow,
        ShowWindow, GW_OWNER, SW_RESTORE,
    };

    /// Table « processus → parent » (instantané de tous les processus).
    fn parent_map() -> std::collections::HashMap<u32, u32> {
        let mut map = std::collections::HashMap::new();
        unsafe {
            let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if snap == INVALID_HANDLE_VALUE {
                return map;
            }
            let mut entry: PROCESSENTRY32W = std::mem::zeroed();
            entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
            if Process32FirstW(snap, &mut entry) != 0 {
                loop {
                    map.insert(entry.th32ProcessID, entry.th32ParentProcessID);
                    if Process32NextW(snap, &mut entry) == 0 {
                        break;
                    }
                }
            }
            CloseHandle(snap);
        }
        map
    }

    /// Première fenêtre principale visible appartenant au processus `pid`.
    fn main_window_of(pid: u32) -> Option<HWND> {
        // EnumWindows appelle `callback` pour chaque fenêtre ; on passe l'état de la
        // recherche via un pointeur caché dans `LPARAM` (mécanisme classique de Win32).
        struct Search {
            pid: u32,
            found: HWND,
        }
        unsafe extern "system" fn callback(hwnd: HWND, lparam: LPARAM) -> i32 {
            let search = unsafe { &mut *(lparam as *mut Search) };
            let mut owner_pid = 0u32;
            unsafe { GetWindowThreadProcessId(hwnd, &mut owner_pid) };
            let is_main = unsafe { IsWindowVisible(hwnd) != 0 && GetWindow(hwnd, GW_OWNER).is_null() };
            if owner_pid == search.pid && is_main {
                search.found = hwnd;
                return 0; // trouvé : on arrête l'énumération
            }
            1 // continuer
        }
        let mut search = Search { pid, found: std::ptr::null_mut() };
        unsafe { EnumWindows(Some(callback), &mut search as *mut Search as LPARAM) };
        (!search.found.is_null()).then_some(search.found)
    }

    pub fn terminal_window_of_ancestors() -> Option<String> {
        let parents = parent_map();
        let mut pid = std::process::id();
        for _ in 0..16 {
            // 16 niveaux max : évite une boucle infinie si un identifiant a été réutilisé
            pid = *parents.get(&pid)?;
            if pid == 0 {
                return None;
            }
            if let Some(hwnd) = main_window_of(pid) {
                return Some((hwnd as usize).to_string());
            }
        }
        None
    }

    pub fn focus_window(handle: &str) -> bool {
        let Ok(raw) = handle.parse::<usize>() else { return false };
        let hwnd = raw as HWND;
        unsafe {
            if IsWindow(hwnd) == 0 {
                return false; // fenêtre fermée depuis
            }
            if IsIconic(hwnd) != 0 {
                ShowWindow(hwnd, SW_RESTORE); // réduite dans la barre des tâches : on la restaure
            }
            SetForegroundWindow(hwnd) != 0
        }
    }
}

#[cfg(windows)]
pub use win::terminal_window_of_ancestors;

#[cfg(not(windows))]
pub fn terminal_window_of_ancestors() -> Option<String> {
    None // macOS : à venir (NSRunningApplication)
}

/// Commande appelée au clic sur la mascotte quand une session attend.
#[tauri::command]
pub fn focus_terminal(handle: String) -> bool {
    #[cfg(windows)]
    {
        win::focus_window(&handle)
    }
    #[cfg(not(windows))]
    {
        let _ = handle;
        false
    }
}
