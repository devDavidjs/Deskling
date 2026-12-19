# Intégration Claude Code

La mascotte suit tes sessions Claude Code :
- elle **réfléchit** quand Claude travaille ;
- elle **fait signe** quand une session attend ta réponse ou une permission, avec un badge « api · 3 min » ;
- elle **fait la fête** quand une tâche se termine ;
- un **clic** sur elle ramène au premier plan le terminal de la session qui attend (Windows, au mieux).

## Installation

1. Lance Deskling au moins une fois. Il crée `hook.json`, qui contient le port et un token secret :
   - Windows : `%APPDATA%\dev.deskling.app\hook.json`
   - macOS : `~/Library/Application Support/dev.deskling.app/hook.json`
2. Affiche la config de hooks, déjà remplie avec le bon chemin :
   - version installée : `deskling hook-config`, ou `"C:\…\Deskling\deskling.exe" hook-config` sous Windows ;
   - version de développement : `pnpm hooks:config`.
3. Copie le contenu de `"hooks"` dans `~/.claude/settings.json`, pour toutes tes sessions. Si une section `"hooks"` existe déjà, fusionne les deux. Deskling ne modifie jamais ce fichier lui-même.

Un exemple avec un chemin à remplacer : [hooks/claude-code-hooks.example.json](../hooks/claude-code-hooks.example.json).

### Événements utilisés

| Événement Claude Code | Envoyé à la mascotte | Réaction |
|---|---|---|
| `UserPromptSubmit`, `PreToolUse` | `prompt`, `tool` | réfléchit |
| `PermissionRequest` | `waiting` | fait signe, badge |
| `Notification` (`idle_prompt`, `elicitation_dialog`, `agent_needs_input`) | `waiting` | fait signe, badge |
| `Stop` | `stop` | fait la fête |
| `SessionEnd` | `end` | retire la session |

`PermissionRequest` arrive tout de suite. La notification `permission_prompt`, elle, n'arrive qu'après environ 6 s d'attente : c'est pour ça qu'on ne l'utilise pas.

## Vie privée et sécurité

- **Ce qui est transmis** : le type d'événement, l'identifiant de session (un code opaque), le **nom du dossier** du projet (désactivable dans le menu Claude Code → « Afficher le nom du projet ») et, sous Windows, un identifiant numérique de la fenêtre du terminal.
- **Ce qui ne l'est jamais** : ton prompt, le code, les noms de fichiers, le chemin du transcript. La commande `deskling hook` ne lit que les champs `session_id` et `cwd` dans ce que Claude Code lui envoie.
- **Le serveur** :
  - il écoute sur `127.0.0.1:47821` seulement, jamais sur le réseau ;
  - il exige le token de `hook.json` ;
  - il refuse les requêtes venant d'un navigateur (en-têtes `Origin` et `Host` vérifiés) ;
  - il accepte au plus 1 Ko par requête et une liste fermée d'événements.
- **Désactivable** : menu Claude Code → « Activer l'intégration ».
- **Ne ralentit jamais Claude Code** :
  - les hooks sont déclarés `"async": true` ;
  - la commande abandonne au bout de 300 ms ;
  - elle termine **toujours** avec le code 0, même quand la mascotte est fermée (mesuré : environ 55 ms dans ce cas, 20 à 40 ms quand elle tourne).

## Limites

- **Ramener le terminal** : seulement sous Windows pour l'instant. Windows peut refuser de passer une fenêtre au premier plan ; il la fait alors clignoter dans la barre des tâches. Dans le terminal intégré de VS Code, c'est VS Code qui revient, pas forcément le bon onglet. macOS est prévu plus tard.
- **Plusieurs instances de Deskling** : une seule peut écouter sur le port 47821. Le menu affiche alors « Indisponible : port occupé ? ».
- **Sessions fantômes** : une session dont on n'a plus de nouvelles depuis 30 min est oubliée, par exemple si Claude Code a été tué sans déclencher `SessionEnd`.
