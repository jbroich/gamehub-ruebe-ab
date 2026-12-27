import { useEffect, useRef, useState } from "react";
import type { DistrictScene } from "./district-scene.ts";
import type { Measurement } from "./stage.ts";

/** Toggles the frame rate, to find out what a computer can do. */
const measurementKey = "F2";

/**
 * The district behind everything else. Until the first frame, and wherever the
 * scene cannot be shown, the picture of the page stays visible.
 */
export function DistrictStage({
  onReady,
}: {
  /** Whoever wants to move figures or the camera gets the scene here. */
  onReady?: (scene: DistrictScene) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [isLive, setIsLive] = useState(false);
  const [trouble, setTrouble] = useState<string>();
  const [measurement, setMeasurement] = useState<Measurement>();
  // The scene must not start again only because the parent was rendered.
  const latestOnReady = useRef(onReady);
  useEffect(() => {
    latestOnReady.current = onReady;
  });

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const end = new AbortController();
    async function run(stage: HTMLDivElement): Promise<void> {
      // Loaded late, because the text of the page is more important.
      const { runStage, MissingGraphicsError } = await import("./stage.ts");
      if (end.signal.aborted) return;
      const listener = {
        onReady(scene: DistrictScene) {
          setIsLive(true);
          latestOnReady.current?.(scene);
        },
        onMeasure: setMeasurement,
      };
      try {
        await runStage(stage, listener, end.signal);
      } catch (error) {
        if (!(error instanceof MissingGraphicsError)) throw error;
        setTrouble(
          "Dein Browser kann das Viertel nicht in 3D zeigen, weil ihm WebGL 2 fehlt. Nimm einen aktuellen Browser oder schalte die Hardwarebeschleunigung ein.",
        );
      }
    }
    run(element).catch((error: unknown) => {
      if (end.signal.aborted) return;
      console.error(error);
      setTrouble(
        "Das Viertel konnte nicht geladen werden. Lade die Seite neu, um es noch einmal zu versuchen.",
      );
    });
    return () => {
      end.abort();
      setIsLive(false);
    };
  }, []);

  return (
    <>
      <div
        ref={container}
        className={isLive ? "stage live" : "stage"}
        aria-hidden="true"
      />
      {trouble && <p className="notice">{trouble}</p>}
      <FrameRate measurement={measurement} />
    </>
  );
}

function FrameRate({ measurement }: { measurement?: Measurement }) {
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (event.key === measurementKey) setIsVisible((before) => !before);
    };
    addEventListener("keydown", toggle);
    return () => removeEventListener("keydown", toggle);
  }, []);
  if (!isVisible) return null;
  return <p className="frame-rate">{describe(measurement)}</p>;
}

function describe(measurement: Measurement | undefined): string {
  if (!measurement) return "Die Szene läuft noch nicht";
  const { framesPerSecond, isCalm, width, height } = measurement;
  const speed = isCalm
    ? "Standbild"
    : framesPerSecond === undefined
      ? "Bildrate wird gemessen …"
      : `${Math.round(framesPerSecond)} Bilder pro Sekunde`;
  return `${speed} bei ${width} × ${height}`;
}
