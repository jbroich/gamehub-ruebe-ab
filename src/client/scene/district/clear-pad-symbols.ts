import type { PadKind } from "../../../shared/map.ts";
import type { Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  drawArrows,
  drawBag,
  drawBolt,
  drawController,
  drawFlag,
  drawPot,
  drawSpiral,
  type Symbol,
  traceOctagon,
} from "./pad-symbols.ts";

const size = 512;

/**
 * Chosen so that any two of them also differ for somebody who cannot tell red
 * from green. The trap is the darkest and the turf the brightest of all.
 */
export const clearPadColors: Record<PadKind, string> = {
  CASH: "#90abb0",
  TURF: "#fad224",
  DUEL: "#d86722",
  STEW: "#ab2d61",
  SWAP: "#7451b2",
  TRAP: "#1b1420",
  KIOSK: "#30bb76",
};

/** One symbol, one color, and a single line around both. */
function createSymbol(kind: PadKind, drawSymbol: Symbol): Drawing {
  const isSpecial = kind !== "CASH";
  return {
    width: size,
    height: size,
    draw(context) {
      context.fillStyle = clearPadColors[kind];
      context.fillRect(0, 0, size, size);
      context.translate(size / 2, size / 2);
      context.lineJoin = context.lineCap = "round";
      if (isSpecial) {
        context.lineWidth = 20;
        context.strokeStyle = kind === "TRAP" ? palette.red : palette.bone;
        context.beginPath();
        traceOctagon(context, 238);
        context.stroke();
      }
      context.scale(2.5, 2.5);
      drawSymbol(context);
    },
  };
}

export const clearPadSymbols: Record<PadKind, Drawing> = {
  CASH: createSymbol("CASH", drawBolt),
  TURF: createSymbol("TURF", drawFlag),
  DUEL: createSymbol("DUEL", drawController),
  STEW: createSymbol("STEW", drawPot),
  SWAP: createSymbol("SWAP", drawArrows),
  TRAP: createSymbol("TRAP", (context) => {
    drawSpiral(context, palette.red);
  }),
  KIOSK: createSymbol("KIOSK", drawBag),
};
