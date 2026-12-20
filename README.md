# Deskling

Une petite créature en pixel art qui vit au-dessus de la barre des tâches (Windows) ou du Dock (macOS). Elle marche, s'assoit, s'endort quand tu t'absentes… et elle a un vrai rôle :

- **Copilote Claude Code** : elle réfléchit pendant que tes sessions travaillent, te fait signe quand l'une d'elles attend ta réponse (badge avec le nom du projet et le temps d'attente) et fête la fin d'une tâche. Un clic ramène le bon terminal au premier plan (Windows).
- **Rappels de pause** : après 30 à 90 min d'activité continue (réglable), elle s'étire. Règle 20-20-20 en option.
- **Minuteur de concentration** : 25 ou 50 min, elle met son casque et reste calme. Compteur de sessions du jour.

![Démo](docs/demo.gif)
<!-- TODO : enregistrer le GIF (docs/demo.gif) avec `pnpm app:demo`. -->

Elle se cache toute seule quand une application est en plein écran. Les clics traversent ses zones transparentes : elle ne gêne jamais ce qu'il y a derrière.

## Installation

Télécharge l'installeur de ton OS dans les [Releases](../../releases).

Les builds ne sont **pas signés** (pas de certificat payant). Ton OS va donc protester la première fois :

- **Windows (SmartScreen)** : « Windows a protégé votre ordinateur » → *Informations complémentaires* → *Exécuter quand même*.
- **macOS (Gatekeeper)** : « impossible de vérifier le développeur » → *Réglages Système → Confidentialité et sécurité* → *Ouvrir quand même*. Ou, dans un terminal :
  ```sh
  xattr -dr com.apple.quarantine /Applications/Deskling.app
  ```

Lancement au démarrage : menu clic droit → *Lancer au démarrage*.

## Utilisation

- **Clic** : elle saute de joie (et ramène le terminal qui attend, s'il y en a un).
- **Glisser-déposer** : attrape-la et pose-la où tu veux, elle retombe sur la barre.
- **Clic droit** (ou icône de la barre système) : taille, pause, masquer, concentration, rappels, skin, Claude Code, langue (FR/EN), quitter.

## Brancher Claude Code

Deskling écoute sur `127.0.0.1` uniquement, avec un token généré au premier lancement. Les hooks Claude Code appellent le binaire `deskling hook <événement>`, qui ne transmet **que** le type d'événement, l'identifiant de session, le nom du dossier et la fenêtre du terminal. Jamais le contenu des prompts ni du code. Si la mascotte est fermée, les hooks échouent en silence (code 0, quelques dizaines de ms).

Deskling ne modifie pas ta config Claude Code. Il te donne le bloc à coller : lance `deskling hook-config` dans un terminal (ou `pnpm hooks:config` en dev), puis colle le résultat dans ton `settings.json` de Claude Code. Détails : [docs/claude-code.md](docs/claude-code.md).

## Vie privée

- Aucune télémétrie, aucune connexion sortante.
- Pour l'inactivité, Deskling lit seulement la **durée** depuis la dernière action (`GetLastInputInfo` sous Windows, `CGEventSourceSecondsSinceLastEventType` sous macOS), jamais les touches. Aucune permission d'accessibilité demandée.
- Les préférences restent en local (stockage de la WebView).

## Limites connues

- **Clics à travers les zones transparentes** : il n'y a pas d'API de « hit-test par pixel » commune aux deux OS. Deskling interroge la position du curseur (toutes les 100 ms près de la mascotte, 500 ms loin) et bascule la fenêtre en mode « ignore la souris ». Un clic très rapide pile sur le bord du sprite peut donc tomber du mauvais côté.
- **Windows** : la barre des tâches cliquée peut repasser brièvement au-dessus de la mascotte.
- **macOS** : la transparence repose sur des API privées de macOS (toujours activées par Tauri). Une mise à jour de macOS peut la casser, et l'app ne pourra pas aller sur le Mac App Store. La détection du plein écran et le retour au terminal ne sont pas encore faits sur macOS.

## Skins

Un skin = un dossier avec `spritesheet.png` + `skin.json`. Rien à compiler. Dépose-le dans le dossier affiché par *Skin → Mes skins*, puis *Skin → Recharger les skins*. Guide complet : [docs/skins.md](docs/skins.md).

```sh
pnpm skin:validate chemin/vers/mon-skin   # vérifie un skin
```

## Développement

Prérequis : Node ≥ 22.18, pnpm, Rust stable, et les [prérequis Tauri](https://tauri.app/start/prerequisites/) de ton OS.

```sh
pnpm install
pnpm app          # lancer en dev
pnpm app:demo     # scénario qui enchaîne toutes les animations
pnpm test         # tests du moteur (Vitest)
pnpm typecheck
cd src-tauri && cargo test --lib
pnpm tauri build  # build de production
```

### Publier une version

Les workflows GitHub Actions lancent les tests sur Windows et macOS à chaque push (`ci.yml`). Pour une version (`release.yml`) :

```sh
# mettre à jour "version" dans package.json, src-tauri/tauri.conf.json et src-tauri/Cargo.toml
git tag v0.1.0
git push origin v0.1.0
```

Les installeurs Windows (`.msi`, `.exe`) et macOS (`.dmg` universel) sont attachés à une release **brouillon**. Rien n'est public tant que tu ne l'as pas publiée sur GitHub.

Architecture et conventions : [CLAUDE.md](CLAUDE.md). Contribuer : [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). La créature est originale.
