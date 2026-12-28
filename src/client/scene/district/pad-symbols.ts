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

/** Where the feet of a figure leave it free, a rim says the same once more. */
const rim = { inside: 200, outside: 256 };
const corner = Math.PI / 4;

/** An octagon, like the pad itself. */
function traceOctagon(context: CanvasRenderingContext2D, reach: number): void {
  for (let side = 0; side < 8; side++) {
    const angle = (side + 0.5) * corner;
    context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
  }
  context.closePath();
}

function drawPlainRim(context: CanvasRenderingContext2D): void {
  context.lineWidth = 9;
  context.strokeStyle = palette.bone;
  context.beginPath();
  traceOctagon(context, rim.inside + 22);
  context.stroke();
}

/** Every other piece of the rim is dark. */
function drawBlocks(
  context: CanvasRenderingContext2D,
  color: string,
  slant: number,
): void {
  context.save();
  context.beginPath();
  traceOctagon(context, rim.outside);
  traceOctagon(context, rim.inside);
  context.clip("evenodd");
  context.fillStyle = color;
  context.fillRect(-size / 2, -size / 2, size, size);
  context.fillStyle = palette.ink;
  const step = corner / 2;
  for (let block = 0; block < 16; block += 2) {
    const angle = block * step;
    context.beginPath();
    for (const [turn, reach] of [
      [0, 170],
      [slant, 270],
      [slant + step, 270],
      [step, 170],
    ] as const) {
      const direction = angle + turn;
      context.lineTo(Math.cos(direction) * reach, Math.sin(direction) * reach);
    }
    context.fill();
  }
  context.restore();
  context.lineWidth = 10;
  context.strokeStyle = palette.ink;
  context.beginPath();
  traceOctagon(context, rim.inside);
  context.stroke();
}

/** Teeth that bite into the middle. */
function drawTeeth(context: CanvasRenderingContext2D): void {
  context.fillStyle = palette.bone;
  context.strokeStyle = palette.ink;
  context.lineWidth = 9;
  for (let tooth = 0; tooth < 16; tooth++) {
    context.save();
    context.rotate((tooth + 0.5) * (corner / 2));
    context.beginPath();
    context.moveTo(262, -46);
    context.lineTo(186, 0);
    context.lineTo(262, 46);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }
}

/** Two arrows that chase each other. */
function drawOrbit(context: CanvasRenderingContext2D): void {
  const reach = 212;
  for (const turn of [0, Math.PI]) {
    context.save();
    context.rotate(turn);
    for (const [width, color] of [
      [42, palette.ink],
      [22, palette.bone],
    ] as const) {
      context.lineWidth = width;
      context.strokeStyle = color;
      context.beginPath();
      context.arc(0, 0, reach, 0.35, 2.5);
      context.moveTo(Math.cos(0.62) * (reach - 38), Math.sin(0.62) * 174);
      context.lineTo(Math.cos(0.3) * reach, Math.sin(0.3) * reach);
      context.lineTo(Math.cos(0.5) * 246, Math.sin(0.5) * 246);
      context.stroke();
    }
    context.restore();
  }
}

/** The awning of the kiosk, seen from above. */
function drawAwning(context: CanvasRenderingContext2D): void {
  context.fillStyle = palette.bone;
  context.strokeStyle = palette.ink;
  context.lineWidth = 9;
  for (let bow = 0; bow < 16; bow++) {
    context.save();
    context.rotate((bow + 0.5) * (corner / 2));
    context.beginPath();
    context.arc(246, 0, 38, 0, Math.PI * 2);
    if (bow % 2) context.fill();
    context.stroke();
    context.restore();
  }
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

function createSymbol(
  kind: PadKind,
  drawSymbol: Symbol,
  drawRim: Symbol = drawPlainRim,
): Drawing {
  return {
    width: size,
    height: size,
    draw(context) {
      context.fillStyle = padColors[kind];
      context.fillRect(0, 0, size, size);
      context.translate(size / 2, size / 2);
      context.lineJoin = context.lineCap = "round";
      drawRim(context);
      context.scale(2.15, 2.15);
      drawSymbol(context);
    },
  };
}

export const padSymbols: Record<PadKind, Drawing> = {
  CASH: createSymbol("CASH", drawBolt),
  TURF: createSymbol("TURF", drawFlag, (context) =>
    drawBlocks(context, palette.bone, 0),
  ),
  DUEL: createSymbol("DUEL", drawController, drawTeeth),
  SWAP: createSymbol("SWAP", drawArrows, drawOrbit),
  TRAP: createSymbol("TRAP", drawSpiral, (context) =>
    drawBlocks(context, palette.acid, 0.3),
  ),
  KIOSK: createSymbol("KIOSK", drawBag, drawAwning),
};
