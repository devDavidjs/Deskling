import { useEffect, useRef } from "react";
import skinJson from "../skins/default/skin.json";
import spritesheetUrl from "../skins/default/spritesheet.png";
import { loadSkin, type Skin } from "./render/skin";
import { startController } from "./controller";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let stop = () => {};
    void loadSkin(skinJson as Skin, spritesheetUrl).then((loaded) => {
      if (cancelled || !canvasRef.current) return;
      stop = startController(canvasRef.current, loaded);
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return <canvas ref={canvasRef} />;
}
