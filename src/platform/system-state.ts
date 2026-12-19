import { invoke } from "@tauri-apps/api/core";

export interface SystemState {
  /** Secondes depuis la dernière entrée clavier/souris. */
  idleSeconds: number;
  /** Une app est en plein écran (Windows ; macOS : voir src-tauri/src/system.rs). */
  fullscreen: boolean;
}

/** Appelle la commande Rust `system_state` (src-tauri/src/system.rs). */
export function readSystemState(): Promise<SystemState> {
  return invoke<SystemState>("system_state");
}
