import { useState } from "react";
import { SceneStage, type Trouble } from "../scene/SceneStage.tsx";
import type { ShowScene, ShowSceneOptions } from "../scene/show/show-scene.ts";

const loadScene = () => import("../scene/show/show-scene.ts");

/** Downloads what the show needs, so that nobody has to wait for that later. */
export function prepareShow(): void {
  // Without it, the show is drawn, and that is no reason to say anything.
  loadScene().catch(() => {});
}

/** The stage in three dimensions, for whoever has a graphics card. */
export function ShowStage({
  options,
  onReady,
  onTrouble,
}: {
  /** Only the first ones count, because the scene is built once. */
  options: ShowSceneOptions;
  onReady: (scene: ShowScene) => void;
  onTrouble: (trouble: Trouble) => void;
}) {
  const [load] = useState(() => async () => {
    const { ShowScene } = await loadScene();
    return (canvas: HTMLCanvasElement, context: WebGL2RenderingContext) =>
      new ShowScene(canvas, context, options);
  });
  return (
    <SceneStage
      layer="MINIGAME"
      loadScene={load}
      needsGraphicsCard
      onReady={onReady}
      onTrouble={onTrouble}
    />
  );
}
