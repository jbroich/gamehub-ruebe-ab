import { useSyncExternalStore } from "react";
import { type Layer, spotlight } from "./spotlight.ts";
import type { Measurement } from "./stage.ts";

/** Toggles the frame rate, to find out what a computer can do. */
const measurementKey = "F2";

/** Stays on while the page changes from the board to a minigame and back. */
let isSwitchedOn = false;

function watchKey(tell: () => void): () => void {
  const toggle = ({ key }: KeyboardEvent) => {
    if (key === measurementKey) tell();
  };
  addEventListener("keydown", toggle);
  return () => removeEventListener("keydown", toggle);
}

// Every stage has a readout, but one key press must only count once. This one
// was there first, so it changes the switch before any readout looks at it.
if (typeof document !== "undefined") {
  watchKey(() => {
    isSwitchedOn = !isSwitchedOn;
  });
}

/** Says how fast and how finely the visible stage draws, after pressing F2. */
export function FrameRate({
  layer,
  measurement,
}: {
  layer: Layer;
  measurement?: Measurement;
}) {
  const isVisible = useSyncExternalStore(watchKey, () => isSwitchedOn);
  const front = useSyncExternalStore(
    spotlight.subscribe,
    () => spotlight.front,
  );
  if (!isVisible || (front ?? layer) !== layer) return null;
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
