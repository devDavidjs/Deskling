---
name: new-skin
description: Crée et valide un nouveau skin Deskling (dossier skins/<nom> avec spritesheet.png + skin.json). À utiliser quand on demande un nouveau skin, une nouvelle palette ou une variante de la mascotte.
---

# /new-skin

Crée un skin dans `skins/<nom>/`, puis le valide. Le format est décrit dans `docs/skins.md`.

## Étapes

1. **Choisir le nom** : un dossier en minuscules avec des tirets (`skins/<nom>/`). Vérifier qu'il n'existe pas déjà.
2. **Choisir la base** :
   - *Variante de couleurs* : ajouter une palette dans `PALETTES`, au début de `scripts/gen-placeholder-sprites.ts`. Elle reprend les mêmes clés que `peche`, avec un `label` qui devient le `name` du skin. Puis lancer `pnpm gen:sprites -- --palette <palette> --out skins/<nom>`.
   - *Autre créature* : écrire un nouveau générateur sur le modèle de `drawCreature`, ou fournir un PNG dessiné à la main avec son `skin.json`.
   - Toujours une **créature originale** : jamais un personnage ou une marque existants.
3. **Valider** : `pnpm skin:validate skins/<nom>` doit afficher ✔. Corriger chaque erreur signalée. Les animations absentes ne bloquent pas, mais il vaut mieux fournir les 11.
4. **Tester** : ajouter `<nom>` à la liste des skins fournis dans `src/render/skin-validate.test.ts`, puis lancer `pnpm test`.
5. **Regarder le résultat** : faire un aperçu agrandi de la planche (agrandissement au plus proche voisin) et l'examiner. Ne jamais affirmer qu'un skin « rend bien » sans l'avoir vu. Sinon, demander à l'utilisateur de le choisir dans le menu **Skin** de l'app et de vérifier.
6. **Résumer** : le chemin, les dimensions, les animations fournies et ce qu'il reste à vérifier à l'œil.
