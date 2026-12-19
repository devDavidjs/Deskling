/** Intégration Claude Code : serveur local (Rust) et événements des hooks. */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { AgentEventKind } from "../engine";

export interface ServerStatus {
  running: boolean;
  port: number;
  error: string | null;
}

/** Payload émis par src-tauri/src/server.rs (déjà validé côté Rust). */
export interface AgentEventPayload {
  kind: AgentEventKind;
  sessionId: string;
  label?: string;
  window?: string;
}

export function setServerEnabled(enabled: boolean): Promise<ServerStatus> {
  return invoke<ServerStatus>("set_server_enabled", { enabled });
}

export async function onAgentEvent(handler: (ev: AgentEventPayload) => void): Promise<() => void> {
  return listen<AgentEventPayload>("agent-event", (e) => handler(e.payload));
}

/** Ramène au premier plan la fenêtre du terminal d'une session (Windows ; au mieux). */
export function focusTerminal(handle: string): Promise<boolean> {
  return invoke<boolean>("focus_terminal", { handle });
}
