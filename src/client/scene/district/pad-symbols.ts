import type { PadKind } from "../../../shared/map.ts";
import type { Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";

const size = 512;

/**
 * Chosen so that any two of them also differ for somebody who cannot tell red
 * from green. The trap is the darkest and the turf the brightest of all.
 */
export const padColors: Record<PadKind, string> = {
  CASH: "#90abb0",
  TURF: "#fad224",
  DUEL: "#d86722",
  /** Beetroot has been in there. */
  STEW: "#ab2d61",
  SWAP: "#7451b2",
  TRAP: "#1b1420",
  KIOSK: "#30bb76",
  START: "#fad224",
};

type Symbol = (context: CanvasRenderingContext2D) => void;

/** Draws a path in bone with an ink outline, so that it reads on any color. */
function strokeTwice(
  context: CanvasRenderingContext2D,
  path: Symbol,
  paint: string = palette.bone,
): void {
  for (const [width, color] of [
    [32, palette.ink],
    [14, paint],
  ] as const) {
    context.lineWidth = width;
    context.strokeStyle = color;
    context.beginPath();
    path(context);
    context.stroke();
  }
}

/** Two notes, one across the other, in the green of the bundles that fly. */
function drawNotes(context: CanvasRenderingContext2D): void {
  for (const [turn, y, paint] of [
    [0.32, -16, "#6d8c43"],
    [-0.16, 12, "#a3c66c"],
  ] as const) {
    context.save();
    context.translate(0, y);
    context.rotate(turn);
    context.beginPath();
    context.rect(-64, -34, 128, 68);
    context.lineWidth = 26;
    context.strokeStyle = palette.ink;
    context.stroke();
    context.lineWidth = 10;
    context.strokeStyle = palette.bone;
    context.stroke();
    context.fillStyle = paint;
    context.fill();
    context.beginPath();
    context.arc(0, 0, 19, 0, 7);
    for (const side of [1, -1]) {
      context.moveTo(47 * side + 6, 0);
      context.arc(47 * side, 0, 6, 0, 7);
    }
    context.fillStyle = palette.ink;
    context.fill();
    context.restore();
  }
}

function drawController(context: CanvasRenderingContext2D): void {
  strokeTwice(context, () => context.roundRect(-64, -36, 128, 72, 30));
  context.fillStyle = palette.bone;
  context.fill();
  context.strokeStyle = context.fillStyle = palette.ink;
  context.lineWidth = 13;
  context.beginPath();
  context.moveTo(-48, 0);
  context.lineTo(-14, 0);
  context.moveTo(-31, -17);
  context.lineTo(-31, 17);
  context.stroke();
  for (const [x, y] of [
    [22, 11],
    [44, -11],
  ] as const) {
    context.beginPath();
    context.arc(x, y, 10, 0, 7);
    context.fill();
  }
}

function drawArrows(context: CanvasRenderingContext2D): void {
  strokeTwice(context, () => {
    for (const side of [1, -1]) {
      context.moveTo(-52 * side, -22 * side);
      context.lineTo(48 * side, -22 * side);
      context.moveTo(26 * side, -46 * side);
      context.lineTo(50 * side, -22 * side);
      context.lineTo(26 * side, 2 * side);
    }
  });
}

function drawSpiral(context: CanvasRenderingContext2D, paint: string): void {
  const path = () => {
    for (let angle = 1; angle < 12.5; angle += 0.15) {
      const radius = angle * 4.8;
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
  };
  strokeTwice(context, path, paint);
}

function drawFlag(context: CanvasRenderingContext2D): void {
  strokeTwice(context, () => {
    context.moveTo(-30, -62);
    context.lineTo(-30, 64);
    context.moveTo(-30, -60);
    context.lineTo(54, -30);
    context.lineTo(-30, 0);
  });
  context.fillStyle = palette.bone;
  context.beginPath();
  context.moveTo(-30, -56);
  context.lineTo(48, -30);
  context.lineTo(-30, -4);
  context.fill();
}

const corner = Math.PI / 4;

/** An octagon, like the pad itself. */
function traceOctagon(context: CanvasRenderingContext2D, reach: number): void {
  for (let side = 0; side < 8; side++) {
    const angle = (side + 0.5) * corner;
    context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
  }
  context.closePath();
}

/** Everybody ends up in it. The lid does not stay on. */
function drawPot(context: CanvasRenderingContext2D): void {
  context.scale(0.8, 0.8);
  strokeTwice(context, () => {
    for (const side of [1, -1]) {
      context.moveTo(44 * side, 2);
      context.lineTo(66 * side, 2);
      context.lineTo(66 * side, 20);
      context.lineTo(44 * side, 20);
    }
  });
  strokeTwice(context, () => {
    context.moveTo(-46, -12);
    context.lineTo(46, -12);
    context.lineTo(42, 50);
    context.quadraticCurveTo(40, 58, 30, 58);
    context.lineTo(-30, 58);
    context.quadraticCurveTo(-40, 58, -42, 50);
    context.closePath();
  });
  context.fillStyle = palette.bone;
  context.fill();
  context.save();
  context.translate(4, -34);
  context.rotate(-0.24);
  strokeTwice(context, () => {
    context.moveTo(-50, 4);
    context.quadraticCurveTo(0, -34, 50, 4);
    context.closePath();
    context.moveTo(-7, -26);
    context.lineTo(7, -26);
  });
  context.fill();
  context.restore();
}

/** A bag that somebody carries away from the kiosk. */
function drawBag(context: CanvasRenderingContext2D): void {
  strokeTwice(context, () => {
    context.moveTo(-26, -24);
    context.bezierCurveTo(-26, -78, 26, -78, 26, -24);
  });
  strokeTwice(context, () => {
    context.moveTo(-50, -26);
    context.lineTo(50, -26);
    context.lineTo(42, 62);
    context.lineTo(-42, 62);
    context.closePath();
  });
  context.fillStyle = palette.bone;
  context.fill();
  // Nobody asks what is in there.
  context.strokeStyle = context.fillStyle = palette.ink;
  context.lineWidth = 13;
  context.beginPath();
  context.arc(0, 2, 17, Math.PI, Math.PI * 2.35);
  context.lineTo(0, 33);
  context.stroke();
  context.beginPath();
  context.arc(0, 50, 8, 0, 7);
  context.fill();
}

/** One symbol, one color, and a single line around both. */
function createSymbol(kind: PadKind, drawSymbol: Symbol): Drawing {
  return {
    width: size,
    height: size,
    draw(context) {
      context.fillStyle = padColors[kind];
      context.fillRect(0, 0, size, size);
      context.translate(size / 2, size / 2);
      context.lineJoin = context.lineCap = "round";
      context.lineWidth = 20;
      context.strokeStyle = kind === "TRAP" ? palette.red : palette.bone;
      context.beginPath();
      traceOctagon(context, 238);
      context.stroke();
      context.scale(2.5, 2.5);
      drawSymbol(context);
    },
  };
}

export const padSymbols: Record<PadKind, Drawing> = {
  CASH: createSymbol("CASH", drawNotes),
  TURF: createSymbol("TURF", drawFlag),
  DUEL: createSymbol("DUEL", drawController),
  STEW: createSymbol("STEW", drawPot),
  SWAP: createSymbol("SWAP", drawArrows),
  TRAP: createSymbol("TRAP", (context) => drawSpiral(context, palette.red)),
  KIOSK: createSymbol("KIOSK", drawBag),
  /** Only for lists, since there is a whole stage on the map. */
  START: createSymbol("START", drawFlag),
};
