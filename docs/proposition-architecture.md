# Proposition : architecture, risques, noms (étape 0)

> Statut : **en attente de validation**. Rien n'est codé.
> Versions relevées le 2026-12-19 : `@tauri-apps/cli` 2.13.1, `@tauri-apps/api` 2.13.0.
> Les points marqués « à vérifier » seront confirmés dans la doc officielle de Tauri 2 avant de coder.

## 1. Arborescence

```
deskling/
├─ src/
│  ├─ engine/          # TS pur : machine à états, physique, horloge injectée
│  │                   # (aucun import de react ou @tauri-apps, bloqué par une règle ESLint)
│  ├─ render/          # canvas + lecture des spritesheets, rendu seulement quand la frame change
│  ├─ platform/        # le seul endroit qui parle à Tauri : fenêtre, moniteurs, events, store
│  ├─ i18n/            # petit dictionnaire FR/EN typé (pas d'i18next)
│  └─ App.tsx
├─ src-tauri/          # Rust réduit au minimum, commenté
│  ├─ main.rs          # setup fenêtre, politique Dock (macOS), plugins
│  ├─ idle.rs          # durée depuis la dernière entrée (Windows/macOS via #[cfg])
│  ├─ passthrough.rs   # clic à travers les zones transparentes (voir risque 1)
│  └─ server.rs        # HTTP local 127.0.0.1 + token
├─ skins/default/      # spritesheet.png + skin.json
├─ scripts/            # génération des sprites provisoires, mesure CPU (Node, multi-OS)
├─ hooks/              # config de hooks Claude Code prête à copier
├─ .claude/skills/new-skin/
├─ CLAUDE.md
└─ docs/
```

## 2. Choix principaux

| Sujet | Choix | Pourquoi |
|---|---|---|
| Fenêtre | Petite (taille du sprite × échelle + marge), `transparent`, `decorations:false`, `alwaysOnTop`, `skipTaskbar`, `focus:false`, `shadow:false` | Pas d'overlay plein écran, comme demandé |
| Déplacement | Le moteur calcule une position en coordonnées **logiques**, `platform/` déplace la fenêtre ; position mise à jour à environ 30 Hz, pas à 60 | Chaque `setPosition` passe par l'IPC, donc on limite le nombre d'appels |
| Moniteurs | `availableMonitors()` + zone de travail de chaque écran (`workArea`, à vérifier dans 2.13), recalcul à chaque changement d'écran ou de DPI | Gère la barre des tâches ou le Dock à n'importe quel endroit |
| Boucle | Pas de temps fixe dans le moteur ; rendu à la cadence de l'animation (8 à 12 fps) et non à 60 fps ; 2 à 4 fps quand elle dort ; arrêt complet quand elle est masquée ou en pause | Objectif < 2 % de CPU |
| Barre système et menus | En **TypeScript** (`@tauri-apps/api/tray` et `menu`) | Moins de Rust pour toi |
| Préférences | ~~`tauri-plugin-store`~~ → `localStorage` de la WebView (étape 3), versionné et validé | Aucune dépendance Rust de plus ; le Rust n'a pas besoin de lire les préférences |
| Démarrage auto | `tauri-plugin-autostart`, désactivé par défaut | |
| Barre système | Feature Cargo `tray-icon` obligatoire, sinon erreur « plugin tray not found » | |
| Inactivité | Windows : `GetLastInputInfo`. macOS : `CGEventSourceSecondsSinceLastEventType`. Environ 15 lignes chacun | Donne **uniquement** une durée. Aucune permission d'accessibilité, aucune touche lue |
| Réduction des animations | `matchMedia('(prefers-reduced-motion)')` dans la WebView | Les deux OS l'exposent à la WebView, à vérifier sur macOS |
| Serveur local | `tiny_http` sur un thread Rust, port fixe configurable, émet un event Tauri vers le front | Petite dépendance, synchrone, facile à lire |

### Moteur (src/engine)

- `step(state, input, dt) => { state, effects }` : pur et testable avec Vitest, sans DOM.
- États : `idle | walk | sit | sleep | happy | grabbed | fall`, plus des « humeurs » liées à Claude (`thinking`, `celebrate`, `waving`) superposées à l'état de base.
- Transitions aléatoires (idle → walk → sit…) tirées d'un RNG à seed injecté, pour que les tests soient déterministes.
- Gravité simple : `vy += g·dt`, on s'arrête au sol (bas de la zone de travail).

### Intégration Claude Code

- Événements Claude Code utilisés : `UserPromptSubmit` / `PreToolUse` → réfléchit, `Stop` → fête, `Notification` → fait signe.
- **Commande de hook recommandée** : le binaire lui-même, `deskling hook stop`. Il lit le token sur disque, envoie `{"type":"stop"}` avec un timeout de 300 ms et **termine toujours avec le code 0**. Il ne lit jamais le JSON que Claude Code transmet au hook, donc aucun prompt ni code ne peut fuiter. Il ne dépend d'aucun shell, et le token n'apparaît pas dans `settings.json`.
- Solution de repli : la même chose avec `curl`, en documentant ses limites selon le shell.
- Sécurité : écoute sur 127.0.0.1 seulement, `Authorization: Bearer <token>` (32 octets aléatoires générés au premier lancement), vérification de l'en-tête `Host` (protection contre le DNS rebinding), rejet des requêtes qui ont un `Origin` (navigateurs), corps limité à 256 octets et liste fermée de types d'événements.

## 3. Risques techniques

1. **Clics à travers les zones transparentes.** Tauri n'a qu'un interrupteur `setIgnoreCursorEvents` pour toute la fenêtre, sans test pixel par pixel.
   Contournement : le Rust interroge la position du curseur (`cursor_position`) environ 15 fois par seconde. Si le curseur est sur un pixel opaque du sprite (masque alpha envoyé par le front), on capte les clics, sinon on les laisse passer.
   - Windows et macOS : le comportement sera le même, avec environ 60 ms de latence sur les bords du sprite.
   - Coût : le polling ne tourne que lorsque le curseur est près de la fenêtre.
   - Le problème reste limité parce que la fenêtre est petite.
2. **macOS : API privées.** *Mise à jour du 2026-12-19 :* d'après la référence de config officielle, `app.macOSPrivateApi` « n'a plus d'effet depuis Tauri 2.12.1+, car ces API sont toujours activées ». On n'a donc rien à activer.
   - Conséquence probable : une app Tauri récente utilise toujours ces API privées, et le Mac App Store reste exclu. On distribue par GitHub Releases. À confirmer si un jour le Store t'intéresse.
   - Une mise à jour de macOS peut casser la transparence.
   - La transparence n'a pas encore été vérifiée sur macOS : c'est à tester sur ton Mac.
   - Masquer l'icône du Dock demande `ActivationPolicy::Accessory`, soit une ligne de Rust.
3. **Vol de focus.** Sous Windows, un `show()` peut activer la fenêtre. Il faudra `focus:false` et une fenêtre non focusable (`focusable`/`setFocusable`, présence dans 2.13 à vérifier, sinon `WS_EX_NOACTIVATE` via quelques lignes Win32). C'est à valider dès l'étape 1.
4. **Fluidité et DPI.** Sur un multi-écran à DPI mixte, passer d'un écran à l'autre peut redimensionner la fenêtre ou la faire sauter sous Windows. Pour l'éviter : tout calculer en coordonnées logiques et convertir au dernier moment.
5. **Premier plan.** Sous Windows, la barre des tâches cliquée peut repasser devant les fenêtres « topmost ». Sous macOS, il faut `visibleOnAllWorkspaces` pour suivre les Spaces. Le comportement face aux apps en plein écran est à décider (je propose : rester masquée).
6. **CPU.** Une WebView inactive coûte déjà un peu. On ne redessine que quand la frame change, et `scripts/measure-cpu` mesure par processus (`typeperf` sous Windows, `ps` sous macOS) sur 60 s.
7. **Glisser-déposer.** `startDragging()` confie le déplacement à l'OS et on perd la main pour la chute. Je propose un drag maison (pointer capture + `setPosition`). Le comportement quand le curseur sort de la petite fenêtre en allant vite est à valider à l'étape 3.
8. **Builds non signés.**
   - Windows : SmartScreen affiche « Informations complémentaires → Exécuter quand même ».
   - macOS : Gatekeeper bloque l'app ; il faut passer par Réglages Système → Confidentialité et sécurité → « Ouvrir quand même », ou lancer `xattr -dr com.apple.quarantine`.
   - Ces points seront documentés dans le README.
9. **Environnement local (bloquant pour l'étape 1)** : **Rust, cargo et pnpm ne sont pas installés** sur cette machine. Voir la section 5.

## Décisions validées (2026-12-19)

- Architecture et nom **Deskling** validés.
- Étape 1 testée sur Windows : « ça fonctionnait assez bien ».
- **Masquée quand une app est en plein écran.**
- Le badge affiche le nom du dossier du projet.

## 3 bis. Utilité concrète (choisie le 2026-12-19)

Trois usages ont été retenus. Tous tournent en local, sans réseau.

### A. Copilote d'agents (multi-sessions Claude Code)

- Elle suit **toutes** les sessions en parallèle : combien travaillent, et lesquelles attendent une réponse et depuis combien de temps. Un petit badge sur la mascotte affiche par exemple « 2 ⏳ ». Elle fait signe quand une session passe en attente.
- Pour distinguer les sessions, la commande `deskling hook` lit le JSON que Claude Code lui transmet et **n'en garde que `session_id`** (un identifiant opaque). Tout le reste est ignoré : prompt, code, chemin du transcript. On reste dans l'esprit de la contrainte « type d'événement seulement ».
- Le **nom du dossier du projet** (dernier segment de `cwd`) est aussi envoyé, pour afficher « api ⏳ 3 min ». *Validé le 2026-12-19, activé par défaut, désactivable dans les préférences.*
- États d'une session :
  - `UserPromptSubmit` / `PreToolUse` → travaille
  - `Notification` → attend une réponse
  - `Stop` → a terminé
  - `SessionEnd`, ou 30 min sans aucun événement → retirée
- Suivi des sessions = module **pur** dans `src/engine/`, testé avec Vitest.
- **Clic → ramener le terminal concerné au premier plan : au mieux, sans garantie.**
  - On remonte la chaîne des processus parents du hook jusqu'à la fenêtre du terminal.
  - Limites : Windows restreint `SetForegroundWindow` (on n'aura peut-être droit qu'à un clignotement dans la barre des tâches). Dans le terminal intégré de VS Code, on ramène VS Code mais pas le bon onglet.
  - On commence par Windows ; macOS ensuite, via `NSRunningApplication`.

### B. Rappels de pause (désactivés par défaut)

- **Temps d'activité réel** : le temps n'est compté que si la dernière entrée clavier ou souris date de moins de 60 s. Une inactivité de plus de 5 min compte comme une pause et remet le compteur à zéro.
- Toutes les 50 min (réglable), elle s'étire et propose une pause. Option micro-pause **20-20-20** : toutes les 20 min, regarder à 20 pieds (environ 6 m) pendant 20 s. Le rappel est une animation courte qui disparaît toute seule, sans fenêtre à fermer.
- Jamais pendant un minuteur de concentration ni pendant une app en plein écran. Détection du plein écran :
  - Windows : `SHQueryUserNotificationState`, une seule API.
  - macOS : heuristique sur la liste des fenêtres. Point de risque.
- Compteur pur dans `src/engine/`, alimenté par la durée d'inactivité déjà lue pour le sommeil.

### C. Minuteur de concentration (Pomodoro)

- Lancement depuis l'icône système (25 / 50 min) ou d'un clic sur la mascotte (menu court).
- Pendant le minuteur, elle met un casque, reste assise et quasi immobile, avec une animation minimale. Les agents restent signalés, de façon discrète (réglable).
- À la fin, elle fait la fête et propose une pause de 5 min, qui est un rappel de pause du type B.
- Le nombre de sessions du jour est stocké localement.

### Conséquences sur le plan

- **Étape 2** : la machine à états gagne des « surcouches » (`focus`, `break`, `agents`) par-dessus l'état de base. Le suivi des sessions et le compteur d'activité y vivent aussi, en logique pure testée.
- **Étape 3** : ajout du minuteur de concentration, des rappels de pause et de la détection du plein écran (qui sert aussi à masquer la mascotte en plein écran).
- **Étape 4** : mode multi-sessions, badge, clic vers le terminal.
- **Sprites à ajouter** : casque, étirement, réflexion, signe de la main, fête, badge.
- **Fenêtre** : le badge reste dans la fenêtre actuelle. Une bulle de texte plus grande demanderait une fenêtre plus haute, avec une zone transparente qui laisse passer les clics (voir risque 1).

## 4. Noms (npm vérifié libre le 2026-12-19)

1. **Deskling** *(recommandé)* : *desk* + *-ling*, « petite créature du bureau ». Se comprend en anglais comme en français. C'est le nom provisoire du dossier.
2. **Tildou** : le tilde `~` des devs plus un suffixe affectueux. La créature pourrait avoir une queue en forme de tilde.
3. **Barlou** : elle vit sur la *barre* des tâches. Sonne très français et mignon.
4. **Bytou** : *byte* + « -ou ». Court, mais plus difficile à rechercher.
5. **Pixelot** : *pixel* + « -lot » (comme « petiot »). Pixel art assumé.

## 5. Prérequis à installer (avec ton accord)

- Rust : `winget install Rustlang.Rustup`, puis `rustup default stable`
- Visual Studio Build Tools, charge de travail « Développement Desktop en C++ » (exigée par Rust MSVC et Tauri)
- WebView2 : déjà présent sur Windows 11
- pnpm : `corepack enable pnpm`
