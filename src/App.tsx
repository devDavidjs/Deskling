import { useEffect, useRef } from "react";
import skinJson from "../skins/default/skin.json";
import spritesheetUrl from "../skins/default/spritesheet.png";
import { loadSkin, type Skin } from "./render/skin";
import { startMascot, type MascotHandle } from "./mascot-loop";
import { quitApp } from "./platform/screen";
import { isDemo, runDemo } from "./demo";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mascot = useRef<MascotHandle | null>(null);

  useEffect(() => {
    let cancelled = false;
    let stopDemo = () => {};
    void loadSkin(skinJson as Skin, spritesheetUrl).then((loaded) => {
      if (cancelled || !canvasRef.current) return;
      const m = startMascot(canvasRef.current, loaded);
      mascot.current = m;
      if (isDemo()) stopDemo = runDemo(m.send);
    });
    return () => {
      cancelled = true;
      stopDemo();
      mascot.current?.stop();
      mascot.current = null;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      onClick={() => mascot.current?.send({ type: "click" })}
      // TEMPORAIRE : double-clic pour quitter, en attendant l'icône système (étape 3).
      onDoubleClick={() => void quitApp()}
    />
  );
}
