# Deskling

Mascotte de bureau en pixel art (Tauri 2 + React + TypeScript strict). Elle vit au-dessus de la barre des tâches ou du Dock. Windows 10/11 et macOS.

## Commandes (pnpm, identiques sur Windows et macOS)

- `pnpm app` : lance l'app en dev (`tauri dev`)
- `pnpm app:demo` : idem, avec un scénario qui enchaîne réflexion, attente, fête, concentration et étirement
- `pnpm test` : tests Vitest du moteur (dont le test de pureté)
- `pnpm typecheck` : vérification TypeScript
- `pnpm gen:sprites` : régénère les sprites provisoires de `skins/default/` (`--palette menthe --out skins/menthe` pour la variante)
- `pnpm skin:validate [dossier]` : valide un ou tous les skins (code 1 si erreur)
- `pnpm hooks:config` : affiche la config de hooks Claude Code pour le binaire de dev (voir docs/claude-code.md)
- `cd src-tauri && cargo test --lib` : tests Rust (validation des événements reçus)
- `pnpm tauri build` : build de production

## Architecture

- `src/engine/` : machine à états **pure**. Pas de React, de Tauri, de DOM, de `Date.now` ni de `Math.random` : `purity.test.ts` le vérifie. Le temps arrive par `dt`, le hasard par `rng.ts`.
  - `body.ts` : états de base (idle, walk, sit, sleep, happy, grabbed, fall) et gravité
  - `sessions.ts` : suivi des sessions Claude Code
  - `activity.ts` : compteur pour les rappels de pause
  - `index.ts` : `step` et `view`, surcouches (focus, rappel, agents) et choix de l'animation
- `src/controller.ts` : orchestration (préférences, souris, barre système, autostart)
- `src/mascot-loop.ts` : relie le moteur à la fenêtre et au canvas (état système interrogé chaque seconde)
- `src/prefs.ts` : préférences dans le localStorage, versionnées et validées ; `src/i18n/` : FR/EN
- `src/render/` : rendu canvas (on ne redessine que si la frame change) et skins
  - `skin-validate.ts` : validateur pur de `skin.json` (partagé app + script)
  - `skin-catalog.ts` : skins embarqués (`import.meta.glob`) + skins utilisateur (commande Rust `list_user_skins`)
- `src/platform/` : **seul** endroit qui appelle Tauri. Coordonnées en pixels physiques.
  - `pointer.ts` : clics à travers les zones transparentes (interrogation du curseur, 100 à 500 ms), clic, glisser-déposer
  - `tray.ts` : icône système et menu du clic droit, reconstruits à chaque changement
  - `system-state.ts` : commande Rust `system_state` (inactivité et plein écran)
- `src-tauri/` : Rust réduit au minimum et commenté (le propriétaire débute en Rust). `system.rs` contient une version par OS, choisie par `#[cfg]`.
  - `server.rs` : serveur HTTP 127.0.0.1 + token ; `hook_cli.rs` : `deskling hook <type>` (toujours code 0) et `hook-config` ; `hook_config.rs` : port et token ; `focus.rs` : fenêtre du terminal (Windows) ; `skins.rs` : lecture des skins du dossier utilisateur
- `skins/<nom>/` : `spritesheet.png` + `skin.json`, une animation par ligne. Guide : `docs/skins.md` ; skill `/new-skin`.
- `docs/` : prompt initial et décisions d'architecture.
- `.github/workflows/` : `ci.yml` (tests Windows + macOS) ; `release.yml` (tag `v*` → builds attachés à une release brouillon)

## Conventions

- Rien ne doit dépendre d'un shell : les scripts sont en Node (TS exécuté directement par Node ≥ 22.18).
- Toute nouvelle permission de fenêtre va dans `src-tauri/capabilities/default.json`.
- Ne jamais affirmer qu'un comportement visuel fonctionne sans l'avoir vu : demander au propriétaire de tester, en précisant l'OS.
- Aucune télémétrie. Les hooks Claude Code ne transmettent que le type d'événement, l'identifiant de session, le nom du dossier et la fenêtre du terminal, jamais de prompt ni de code. Ne jamais modifier `~/.claude/settings.json` de l'utilisateur.
- Le projet avance par étapes (voir `docs/prompt-initial.md`, fichier local non versionné) : s'arrêter après chacune pour validation.
