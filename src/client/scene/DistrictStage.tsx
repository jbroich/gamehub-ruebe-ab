import { useState } from "react";
import type { DistrictScene } from "./district-scene.ts";
import { SceneStage, type Trouble } from "./SceneStage.tsx";
import type { CreateScene } from "./stage.ts";

async function loadDistrict(): Promise<CreateScene<DistrictScene>> {
  const [{ DistrictScene }, { readClarity }] = await Promise.all([
    import("./district-scene.ts"),
    import("./district/emphasis.ts"),
  ]);
  const clarity = readClarity(location.search);
  return (canvas, context) => new DistrictScene(canvas, context, clarity);
}

const explanations: Record<Trouble, string> = {
  UNSUPPORTED:
    "Dein Browser kann das Viertel nicht in 3D zeigen, weil ihm WebGL 2 fehlt. Nimm einen aktuellen Browser oder schalte die Hardwarebeschleunigung ein.",
  BROKEN:
    "Das Viertel konnte nicht geladen werden. Lade die Seite neu, um es noch einmal zu versuchen.",
};

/**
 * The district behind everything else. Until the first frame, and wherever the
 * scene cannot be shown, the picture of the page stays visible. It pauses by
 * itself while a minigame shows its own scene.
 */
export function DistrictStage({
  onReady,
  onMissing,
}: {
  /** Whoever wants to move figures or the camera gets the scene here. */
  onReady?: (scene: DistrictScene) => void;
  /** There is no scene, or none any longer. */
  onMissing?: () => void;
}) {
  const [trouble, setTrouble] = useState<Trouble>();
  return (
    <>
      <SceneStage
        layer="DISTRICT"
        loadScene={loadDistrict}
        onReady={onReady}
        onTrouble={(trouble) => {
          setTrouble(trouble);
          onMissing?.();
        }}
      />
      {trouble && <p className="notice">{explanations[trouble]}</p>}
    </>
  );
}
