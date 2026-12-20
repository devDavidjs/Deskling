/** Format d'un skin : un dossier avec spritesheet.png + skin.json (voir docs/skins.md). */
import type { SkinAnimationJson, SkinJson } from "./skin-validate";

export type SkinAnimation = SkinAnimationJson;
export type Skin = SkinJson;

export interface LoadedSkin {
  skin: Skin;
  image: HTMLImageElement;
}

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
