import type { PadKind } from "../../../shared/map.ts";
import type { Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";

const size = 512;

const padColors: Record<PadKind, string> = {
  CASH: palette.blue,
  TURF: "#f4c41c",
  DUEL: palette.orange,
  SWAP: palette.purple,
  TRAP: "#d6301c",
  KIOSK: "#3f9a4b",
};

type Symbol = (context: CanvasRenderingContext2D) => void;

/** Draws a path in bone with an ink outline, so that it reads on any color. */
function strokeTwice(context: CanvasRenderingContext2D, path: Symbol): void {
  for (const [width, color] of [
    [32, palette.ink],
    [14, palette.bone],
  ] as const) {
    context.lineWidth = width;
    context.strokeStyle = color;
    context.beginPath();
    path(context);
    context.stroke();
  }
}

function drawBolt(context: CanvasRenderingContext2D): void {
  strokeTwice(context, () => {
    context.moveTo(18, -70);
    context.lineTo(-42, 12);
    context.lineTo(-4, 12);
    context.lineTo(-18, 70);
    context.lineTo(44, -14);
    context.lineTo(4, -14);
    context.closePath();
  });
  context.fillStyle = palette.bone;
  context.fill();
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

function drawSpiral(context: CanvasRenderingContext2D): void {
  strokeTwice(context, () => {
    for (let angle = 1; angle < 12.5; angle += 0.15) {
      const radius = angle * 4.8;
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
  });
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

function createSymbol(kind: PadKind, drawSymbol: Symbol): Drawing {
  return {
    width: size,
    height: size,
    draw(context) {
      context.fillStyle = padColors[kind];
      context.fillRect(0, 0, size, size);
      context.translate(size / 2, size / 2);
      context.scale(2.35, 2.35);
      context.lineJoin = context.lineCap = "round";
      drawSymbol(context);
    },
  };
}

export const padSymbols: Record<PadKind, Drawing> = {
  CASH: createSymbol("CASH", drawBolt),
  TURF: createSymbol("TURF", drawFlag),
  DUEL: createSymbol("DUEL", drawController),
  SWAP: createSymbol("SWAP", drawArrows),
  TRAP: createSymbol("TRAP", drawSpiral),
  KIOSK: createSymbol("KIOSK", drawBag),
};
