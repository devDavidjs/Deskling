import { useEffect, useRef } from "react";
import { loadCatalog } from "./render/skin-catalog";
import { startController } from "./controller";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let stop = () => {};
    void loadCatalog().then((catalog) => {
      if (cancelled || !canvasRef.current || catalog.entries.length === 0) return;
      stop = startController(canvasRef.current, catalog);
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return <canvas ref={canvasRef} />;
}
