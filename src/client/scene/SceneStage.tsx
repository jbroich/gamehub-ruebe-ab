import { useEffect, useRef, useState } from "react";
import { FrameRate } from "./FrameRate.tsx";
import { type Layer, spotlight } from "./spotlight.ts";
import type { CreateScene, Measurement, StageScene } from "./stage.ts";

/** Why there is nothing to see. */
export type Trouble =
  /** This browser or computer cannot show it at all. */
  | "UNSUPPORTED"
  /** Something went wrong, so another try may help. */
  | "BROKEN";

/**
 * Any living scene, in all the space its parent has. Until the first frame, and
 * wherever a scene cannot be shown, whatever is behind it stays visible.
 */
export function SceneStage<Scene extends StageScene>({
  layer,
  loadScene,
  needsGraphicsCard = false,
  onReady,
  onTrouble,
}: {
  layer: Layer;
  /** Scenes are loaded late, because the text of the page is more important. */
  loadScene: () => Promise<CreateScene<Scene>>;
  needsGraphicsCard?: boolean;
  /** Whoever wants to change something in the scene gets it here. */
  onReady?: (scene: Scene) => void;
  onTrouble: (trouble: Trouble) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [isLive, setIsLive] = useState(false);
  const [measurement, setMeasurement] = useState<Measurement>();
  // The scene must not start again only because the parent was rendered.
  const latest = useRef({ loadScene, onReady, onTrouble });
  useEffect(() => {
    latest.current = { loadScene, onReady, onTrouble };
  });

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const end = new AbortController();
    const turn = spotlight.enter(layer);
    const fail = (trouble: Trouble): void => {
      if (end.signal.aborted) return;
      // Whatever is behind this stage takes over again.
      close();
      latest.current.onTrouble(trouble);
    };
    const close = (): void => {
      end.abort();
      turn.leave();
      setIsLive(false);
    };
    const run = async (): Promise<void> => {
      const [{ runStage, MissingGraphicsError }, createScene] =
        await Promise.all([import("./stage.ts"), latest.current.loadScene()]);
      if (end.signal.aborted) return;
      const listener = {
        onReady(scene: Scene) {
          setIsLive(true);
          latest.current.onReady?.(scene);
        },
        onMeasure: setMeasurement,
        onLost: () => fail("BROKEN"),
        onTooSlow: () => fail("UNSUPPORTED"),
      };
      try {
        const plan = { createScene, needsGraphicsCard, turn };
        await runStage(element, plan, listener, end.signal);
      } catch (error) {
        if (!(error instanceof MissingGraphicsError)) throw error;
        fail("UNSUPPORTED");
      }
    };
    run().catch((error: unknown) => {
      if (!end.signal.aborted) console.error(error);
      fail("BROKEN");
    });
    return close;
  }, [layer, needsGraphicsCard]);

  return (
    <>
      <div
        ref={container}
        className={isLive ? "stage live" : "stage"}
        data-layer={layer}
        aria-hidden="true"
      />
      <FrameRate layer={layer} measurement={measurement} />
    </>
  );
}
