import { useEffect, useRef } from "react";
import type { PadKind } from "../shared/map.ts";

/** Twice as large as it appears at most. */
const size = 128;

/** A pad as it lies on the board, painted by the same code as in the scene. */
export function PadSign({ kind }: { kind: PadKind }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let isGone = false;
    async function paint(): Promise<void> {
      const { padSymbols } = await import("./scene/district/pad-symbols.ts");
      const paper = canvas.current?.getContext("2d");
      if (isGone || !paper) return;
      const { width, height, draw } = padSymbols[kind];
      paper.reset();
      paper.scale(size / width, size / height);
      draw(paper);
    }
    // Without its picture, it still has its name.
    paint().catch(console.error);
    return () => {
      isGone = true;
    };
  }, [kind]);
  return (
    <canvas
      ref={canvas}
      className="pad-sign"
      data-kind={kind}
      width={size}
      height={size}
      aria-hidden="true"
    />
  );
}
