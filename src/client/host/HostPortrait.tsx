import { useEffect, useRef, useState } from "react";
import type { HostFace } from "../scene/host/host-face.ts";
import type { Mood } from "./script.ts";

/** Twice as large as it appears at most. */
const size = 300;
const flapMs = 130;

const restingFaces: Readonly<Record<Mood, HostFace>> = {
  TALK: "MUTTERING",
  POINT: "MUTTERING",
  LAUGH: "LAUGHING",
  BORED: "BORED",
  SHOCKED: "SHOCKED",
};

/** Kresse as a drawing, painted by the same code as in the scene. */
export function HostPortrait({
  mood,
  isTalking,
}: {
  mood: Mood;
  isTalking: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isShouting, setIsShouting] = useState(false);
  useEffect(() => {
    if (!isTalking) return;
    const flaps = setInterval(() => setIsShouting((before) => !before), flapMs);
    return () => {
      clearInterval(flaps);
      setIsShouting(false);
    };
  }, [isTalking]);
  const face = isShouting ? "SHOUTING" : restingFaces[mood];
  useEffect(() => {
    let isGone = false;
    async function paint(): Promise<void> {
      // Loaded late, because the text of the page is more important.
      const { paintHost } = await import("./paint-host.ts");
      const paper = canvas.current?.getContext("2d");
      if (!isGone && paper) paintHost(paper, face, size);
    }
    // Without her picture, she can still be read.
    paint().catch(console.error);
    return () => {
      isGone = true;
    };
  }, [face]);
  return <canvas ref={canvas} width={size} height={size} aria-hidden="true" />;
}
