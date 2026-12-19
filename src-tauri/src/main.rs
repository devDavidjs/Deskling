// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // `deskling hook <événement>` (appelé par Claude Code) : on envoie l'événement
    // et on quitte tout de suite, sans jamais ouvrir de fenêtre.
    if let Some(code) = deskling_lib::cli() {
        std::process::exit(code);
    }
    deskling_lib::run()
}
