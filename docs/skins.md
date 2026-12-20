# Making a skin

A skin is **a folder with two files**: nothing to compile, no code to touch.

```
my-skin/
├─ spritesheet.png   all the frames, one animation per row
└─ skin.json         describes the sheet
```

## Where to put it

| For… | Folder |
|---|---|
| just you | Windows: `%APPDATA%\dev.deskling.app\skins\my-skin\`<br>macOS: `~/Library/Application Support/dev.deskling.app/skins/my-skin/` |
| adding it to the project (pull request) | `skins/my-skin/` in the repository |

The exact path is shown in the **Skin → My skins: …** menu. After adding or changing a skin, click **Skin → Reload skins**.

## spritesheet.png

- A grid of fixed-size frames, for example 32×32 px.
- **One row per animation**, frames from left to right.
- **Transparent** background: clicks go through transparent pixels, and only visible pixels are clickable.
- The character faces one direction (the `facing` field). For the other direction, the app flips the image.
- The bottom of the frame is the ground: feet must touch the last row of pixels.
- The image is scaled by an **integer** factor (crisp pixels). With 32 px frames, the medium size shows it at ×3.

## skin.json

```json
{
  "name": "My skin",
  "author": "Your name",
  "frameWidth": 32,
  "frameHeight": 32,
  "facing": "right",
  "animations": {
    "idle": { "row": 0, "frames": 4, "fps": 3, "loop": true },
    "walk": { "row": 1, "frames": 4, "fps": 8, "loop": true }
  }
}
```

| Field | Rule |
|---|---|
| `name` | label shown in the menu |
| `author` | optional |
| `frameWidth`, `frameHeight` | integers from 1 to 256; the image size must be a multiple of them |
| `facing` | `"right"` or `"left"`: the direction the character faces on the sheet |
| `animations.<name>.row` | row number, starting at 0 |
| `animations.<name>.frames` | number of frames in that row |
| `animations.<name>.fps` | frames per second, above 0 and up to 60 |
| `animations.<name>.loop` | `true` to loop |

### Recognized animations

Only **`idle`** is required: any missing animation falls back to `idle`.

| Name | When |
|---|---|
| `idle` | standing, at rest |
| `walk` | walking |
| `sit` | sitting |
| `sleep` | asleep (after 5 min of inactivity) |
| `happy` | happy: click, task finished, end of focus session |
| `grabbed` | picked up with the mouse |
| `fall` | falling after being dropped |
| `think` | a Claude Code session is working |
| `wave` | a Claude Code session is waiting for your answer |
| `stretch` | break reminder |
| `focus` | focus timer (the default skin puts headphones on) |

## Checking a skin

```sh
pnpm skin:validate path/to/my-skin
```

The script reports every problem (dimensions, row outside the image, missing field…) and lists missing animations. The app runs the same validation: an invalid skin doesn't show up in the menu, and the error appears in the developer console.

## Starting from an existing skin

```sh
pnpm gen:sprites -- --palette menthe --out skins/my-skin
```

This script generates the default skin's 11 animations with another color palette. Palettes are defined at the top of `scripts/gen-placeholder-sprites.ts`. You can also copy `skins/default/` and redraw the sheet in your favorite pixel-art editor.

## Rules for skins in the repository

- **Original creatures only**: no character, brand or recognizable style from an existing work.
- MIT-compatible license (your own work, or CC0).
