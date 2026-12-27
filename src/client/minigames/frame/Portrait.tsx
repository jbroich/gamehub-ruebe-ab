import { useEffect, useRef } from "react";
import { characterNameOf } from "../../characters.ts";

/** Twice as large as it appears at most. */
const size = 200;

/** The face of a character, painted by the same code as in the scene. */
export function Portrait({ character }: { character: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let isGone = false;
    async function paint(): Promise<void> {
      // Loaded late, because the text of the page is more important.
      const { paintPortrait } = await import("./paint-portrait.ts");
      const paper = canvas.current?.getContext("2d");
      if (isGone || !paper) return;
      paintPortrait(paper, characterNameOf(character), size);
    }
    // Without its picture, a card still says everything.
    paint().catch(console.error);
    return () => {
      isGone = true;
    };
  }, [character]);
  return (
    <canvas
      ref={canvas}
      className="portrait"
      width={size}
      height={size}
      aria-hidden="true"
    />
  );
}
