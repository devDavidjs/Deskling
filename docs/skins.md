# Créer un skin

Un skin, c'est **un dossier avec deux fichiers** : rien à compiler, aucun code à toucher.

```
mon-skin/
├─ spritesheet.png   toutes les images, une animation par ligne
└─ skin.json         la description de la planche
```

## Où le déposer

| Pour… | Dossier |
|---|---|
| toi seul | Windows : `%APPDATA%\dev.deskling.app\skins\mon-skin\`<br>macOS : `~/Library/Application Support/dev.deskling.app/skins/mon-skin/` |
| l'intégrer au projet (pull request) | `skins/mon-skin/` dans le dépôt |

Le chemin exact est affiché dans le menu **Skin → Mes skins : …**. Après avoir déposé ou modifié un skin, choisis **Skin → Recharger les skins**.

## spritesheet.png

- Une grille de frames de taille fixe, par exemple 32×32 px.
- **Une ligne par animation**, les frames de gauche à droite.
- Fond **transparent** : les clics traversent les pixels transparents, et seuls les pixels visibles sont cliquables.
- Le personnage regarde dans une direction (champ `facing`). Pour l'autre sens, l'app retourne l'image.
- Le bas de la frame correspond au sol : les pieds doivent toucher la dernière ligne de pixels.
- L'image est agrandie par un facteur **entier** (pixels nets). Avec des frames de 32 px, la taille moyenne affiche un agrandissement ×3.

## skin.json

```json
{
  "name": "Mon skin",
  "author": "Ton nom",
  "frameWidth": 32,
  "frameHeight": 32,
  "facing": "right",
  "animations": {
    "idle": { "row": 0, "frames": 4, "fps": 3, "loop": true },
    "walk": { "row": 1, "frames": 4, "fps": 8, "loop": true }
  }
}
```

| Champ | Règle |
|---|---|
| `name` | texte affiché dans le menu |
| `author` | facultatif |
| `frameWidth`, `frameHeight` | entiers de 1 à 256 ; la taille de l'image doit en être un multiple |
| `facing` | `"right"` ou `"left"` : sens dans lequel le personnage regarde sur la planche |
| `animations.<nom>.row` | numéro de ligne, à partir de 0 |
| `animations.<nom>.frames` | nombre de frames sur cette ligne |
| `animations.<nom>.fps` | images par seconde, entre 0 (exclu) et 60 |
| `animations.<nom>.loop` | `true` pour jouer en boucle |

### Animations reconnues

Seule **`idle`** est obligatoire : toute animation absente est remplacée par `idle`.

| Nom | Quand |
|---|---|
| `idle` | debout, au repos |
| `walk` | marche |
| `sit` | assise |
| `sleep` | dort (après 5 min sans activité) |
| `happy` | contente : clic, tâche finie, fin de concentration |
| `grabbed` | soulevée à la souris |
| `fall` | chute après avoir été lâchée |
| `think` | une session Claude Code travaille |
| `wave` | une session Claude Code attend ta réponse |
| `stretch` | rappel de pause |
| `focus` | minuteur de concentration (le skin par défaut met un casque) |

## Vérifier un skin

```sh
pnpm skin:validate chemin/vers/mon-skin
```

Le script signale chaque problème (dimensions, ligne hors de l'image, champ manquant…) et liste les animations absentes. L'app applique la même validation : un skin invalide n'apparaît pas dans le menu, et l'erreur s'affiche dans la console de développement.

## Partir d'un skin existant

```sh
pnpm gen:sprites -- --palette menthe --out skins/mon-skin
```

Ce script génère les 11 animations du skin par défaut avec une autre palette de couleurs. Les palettes se trouvent au début de `scripts/gen-placeholder-sprites.ts`. Tu peux aussi copier `skins/default/` et redessiner la planche dans ton éditeur de pixel art préféré.

## Règles pour les skins du dépôt

- **Créature originale uniquement** : aucun personnage, aucune marque ni aucun style reconnaissable d'une œuvre existante.
- Licence compatible MIT (ton propre travail, ou CC0).
