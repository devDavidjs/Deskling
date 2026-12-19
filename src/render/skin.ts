/** Format d'un skin : un dossier avec spritesheet.png + skin.json (documenté à l'étape 5). */
export interface SkinAnimation {
  /** Ligne de la spritesheet (0 = première ligne). */
  row: number;
  frames: number;
  fps: number;
  loop: boolean;
}

export interface Skin {
  name: string;
  frameWidth: number;
  frameHeight: number;
  /** Direction dans laquelle la créature regarde dans le PNG. */
  facing: "left" | "right";
  animations: Record<string, SkinAnimation>;
}

export interface LoadedSkin {
  skin: Skin;
  image: HTMLImageElement;
}

export async function loadSkin(skin: Skin, imageUrl: string): Promise<LoadedSkin> {
  const image = new Image();
  image.src = imageUrl;
  await image.decode();
  return { skin, image };
}
