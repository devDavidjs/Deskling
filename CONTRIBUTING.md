# Contribuer à Deskling

Merci ! Les contributions les plus simples et les plus bienvenues : **les skins**.

## Proposer un skin

1. Crée `skins/<nom>/` avec `spritesheet.png` et `skin.json` (voir [docs/skins.md](docs/skins.md)).
2. Vérifie-le : `pnpm skin:validate skins/<nom>`.
3. Teste-le dans l'app (`pnpm app`, puis menu *Skin*).
4. Ouvre une pull request avec une capture.

Règles : créature **originale** (aucun personnage existant ni marque), fond transparent, et tu dois avoir les droits sur les images. Le skin est publié sous la licence MIT du projet.

## Contribuer au code

```sh
pnpm install
pnpm app
pnpm test && pnpm typecheck
cd src-tauri && cargo test --lib
```

Avant d'ouvrir une PR :

- `pnpm test`, `pnpm typecheck` et `cargo test --lib` passent.
- Le moteur (`src/engine/`) reste **pur** : pas de React, de Tauri, de DOM, de `Date.now` ni de `Math.random`. Le test de pureté le vérifie.
- Les appels à Tauri restent dans `src/platform/`.
- Le Rust reste court et commenté, avec un code par OS choisi par `#[cfg]`.
- Pour un changement visuel, précise sur quel OS tu l'as vu fonctionner (Windows, macOS ou les deux).

## Ce qu'on n'acceptera pas

- Toute télémétrie ou connexion sortante.
- Lire les touches tapées, le contenu des prompts ou du code.
- Modifier automatiquement la config de l'utilisateur (Claude Code ou autre).

## Signaler un bug

Indique ton OS et sa version, l'échelle d'affichage (100 %, 125 %…) et le nombre d'écrans. Ce sont les causes les plus fréquentes de bugs de position.
