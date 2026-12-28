import type { BufferGeometry, Object3D } from "three";
import { cel, type Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, type Part, type Position } from "../ink/parts.ts";
import { createPanel } from "../shapes/geometries.ts";
import { measureStencil, writeStencil } from "../shapes/stencil.ts";

/** What somebody sprayed, stuck or nailed to the walls of the district. */

type Artist = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
) => void;

interface Piece {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly draw: Artist;
}

const sheetWidth = 2048;
const sheetHeight = 1024;

/** The largest letters with which every line still fits on a piece. */
function fit(lines: readonly string[], height: number, width: number): number {
  const widest = Math.max(...lines.map((line) => measureStencil(line, height)));
  return height * Math.min(1, (width - 36) / widest);
}

/** Fat letters with a dark edge, one line below the other. */
function write(
  context: CanvasRenderingContext2D,
  lines: readonly string[],
  color: string,
  { x, top, height }: { x: number; top: number; height: number },
  edge = 0.34,
): void {
  const layers = [
    { weight: edge, paint: palette.ink },
    { weight: 0.18, paint: color },
  ];
  for (const { weight, paint } of layers) {
    if (weight === 0) continue;
    context.strokeStyle = paint;
    lines.forEach((line, row) => {
      writeStencil(context, line, {
        x,
        y: top + row * height * 1.35,
        height,
        weight,
      });
    });
  }
}

/** Sprayed in a hurry, so it runs down here and there. */
function spray(lines: readonly string[], color: string): Artist {
  return (context, width, height) => {
    const highest = (height * 0.68) / (lines.length * 1.35 - 0.35);
    const letterHeight = fit(lines, highest, width);
    const top = height * 0.12;
    write(context, lines, color, { x: width / 2, top, height: letterHeight });
    context.strokeStyle = color;
    context.lineWidth = 7;
    for (const [across, length] of [
      [0.18, 0.13],
      [0.43, 0.2],
      [0.71, 0.1],
      [0.84, 0.17],
    ] as const) {
      context.beginPath();
      context.moveTo(across * width, height * 0.76);
      context.lineTo(across * width, height * (0.78 + length));
      context.stroke();
    }
  };
}

function drawPaper(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
): void {
  context.fillStyle = color;
  context.strokeStyle = palette.ink;
  context.lineWidth = 9;
  context.beginPath();
  // The lower corner is torn off.
  context.moveTo(8, 10);
  context.lineTo(width - 8, 6);
  context.lineTo(width - 12, height * 0.84);
  context.lineTo(width * 0.82, height * 0.88);
  context.lineTo(width * 0.76, height - 8);
  context.lineTo(12, height - 12);
  context.closePath();
  context.fill();
  context.stroke();
}

function poster(
  color: string,
  title: string,
  footer: string,
  drawPicture: (context: CanvasRenderingContext2D) => void,
): Artist {
  return (context, width, height) => {
    drawPaper(context, width, height, color);
    write(context, [title], palette.ink, {
      ...{ x: width / 2, top: 30 },
      height: fit([title], 38, width - 20),
    });
    write(context, [footer], palette.rust, {
      x: width / 2 - 12,
      top: height - 74,
      height: fit([footer], 34, width - 40),
    });
    context.save();
    context.translate(width / 2, height * 0.51);
    context.strokeStyle = palette.ink;
    context.lineWidth = 9;
    context.lineJoin = context.lineCap = "round";
    drawPicture(context);
    context.restore();
  };
}

/** The picture of a thug on a list nobody wants to be on */
function drawCarrot(context: CanvasRenderingContext2D): void {
  context.fillStyle = palette.leaf;
  for (const lean of [-34, 0, 34]) {
    context.beginPath();
    context.ellipse(lean * 0.7, -92, 13, 36, lean / 60, 0, 7);
    context.fill();
    context.stroke();
  }
  context.fillStyle = palette.orange;
  context.beginPath();
  context.moveTo(-56, -62);
  context.quadraticCurveTo(0, -92, 56, -62);
  context.quadraticCurveTo(48, 34, 0, 100);
  context.quadraticCurveTo(-48, 34, -56, -62);
  context.fill();
  context.stroke();
  context.fillStyle = palette.ink;
  for (const side of [-1, 1]) {
    context.beginPath();
    context.arc(side * 20, -24, 7, 0, 7);
    context.fill();
    context.beginPath();
    context.moveTo(side * 38, -52);
    context.lineTo(side * 8, -36);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(-18, 14);
  context.lineTo(16, 8);
  context.stroke();
}

/** Somebody small is missing. */
function drawPea(context: CanvasRenderingContext2D): void {
  context.fillStyle = palette.leaf;
  context.beginPath();
  context.arc(0, 0, 17, 0, 7);
  context.fill();
  context.stroke();
  context.lineWidth = 6;
  context.setLineDash([14, 13]);
  context.beginPath();
  context.arc(0, 0, 62, 0, 7);
  context.stroke();
}

function drawPot(context: CanvasRenderingContext2D): void {
  context.fillStyle = palette.slate;
  context.beginPath();
  context.roundRect(-70, -24, 140, 98, [4, 4, 34, 34]);
  context.fill();
  context.stroke();
  for (const side of [-1, 1]) {
    context.beginPath();
    context.arc(side * 78, 8, 15, 0, 7);
    context.stroke();
    context.beginPath();
    context.moveTo(side * 30, -44);
    context.quadraticCurveTo(side * 6, -66, side * 30, -92);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(-82, -24);
  context.lineTo(82, -24);
  context.stroke();
}

function board(lines: readonly string[], color: string, ink: string): Artist {
  return (context, width, height) => {
    context.fillStyle = color;
    context.strokeStyle = palette.ink;
    context.lineWidth = 12;
    context.beginPath();
    context.roundRect(6, 6, width - 12, height - 12, 16);
    context.fill();
    context.stroke();
    const highest = (height - 74) / (lines.length * 1.35 - 0.35);
    const letterHeight = fit(lines, highest, width - 30);
    const text = letterHeight * (lines.length * 1.35 - 0.35);
    const top = (height - text) / 2;
    const place = { x: width / 2, top, height: letterHeight };
    write(context, lines, ink, place, 0);
  };
}

/** A turnip with a crown, the tag of somebody who wants to be king. */
function drawTag(context: CanvasRenderingContext2D): void {
  context.lineJoin = context.lineCap = "round";
  context.translate(128, 130);
  for (const [width, color] of [
    [34, palette.ink],
    [15, palette.neonGreen],
  ] as const) {
    context.lineWidth = width;
    context.strokeStyle = color;
    context.beginPath();
    context.ellipse(0, 22, 66, 54, 0, 0, 7);
    context.moveTo(0, 78);
    context.lineTo(8, 108);
    context.moveTo(-46, -44);
    context.lineTo(-54, -96);
    context.lineTo(-22, -66);
    context.lineTo(0, -104);
    context.lineTo(22, -66);
    context.lineTo(54, -96);
    context.lineTo(46, -44);
    context.moveTo(-28, 10);
    context.lineTo(-20, 16);
    context.moveTo(28, 10);
    context.lineTo(20, 16);
    context.moveTo(-24, 44);
    context.lineTo(24, 40);
    context.stroke();
  }
}

const pieces = {
  CABBAGE_RULES: {
    ...{ left: 0, top: 0, width: 640, height: 240 },
    draw: spray(["KOHL", "REGIERT"], palette.neonGreen),
  },
  PEAS: {
    ...{ left: 0, top: 250, width: 640, height: 240 },
    draw: spray(["3 ERBSEN", "WAREN HIER"], palette.acid),
  },
  SNITCH: {
    ...{ left: 0, top: 500, width: 640, height: 240 },
    draw: spray(["WER PETZT", "WIRD SUPPE"], "#ff6a3a"),
  },
  LEEK: {
    ...{ left: 660, top: 880, width: 530, height: 130 },
    draw: spray(["LAUCH STINKT"], palette.neonBlue),
  },
  SALAD: {
    ...{ left: 0, top: 750, width: 640, height: 240 },
    draw: spray(["SALAT IST", "KEIN BEILEID"], palette.bone),
  },
  TAG: { ...{ left: 1500, top: 0, width: 256, height: 256 }, draw: drawTag },
  WANTED: {
    ...{ left: 660, top: 0, width: 260, height: 370 },
    draw: poster(palette.bone, "GESUCHT", "500", drawCarrot),
  },
  MISSING: {
    ...{ left: 940, top: 0, width: 260, height: 370 },
    draw: poster("#d8e0c0", "VERMISST", "1 ERBSE", drawPea),
  },
  STEW: {
    ...{ left: 1220, top: 0, width: 260, height: 370 },
    draw: poster("#e8b64a", "HEUTE", "EINTOPF", drawPot),
  },
  NO_FRUIT: {
    ...{ left: 660, top: 390, width: 520, height: 260 },
    draw: board(["OBST MUSS", "DRAUSSEN", "BLEIBEN"], palette.bone, "#b3261a"),
  },
  VINEGAR: {
    ...{ left: 1200, top: 390, width: 420, height: 170 },
    draw: board(["ESSIG"], palette.acid, palette.ink),
  },
  FRIES: {
    ...{ left: 660, top: 670, width: 520, height: 200 },
    draw: board(["POMMES"], palette.rust, palette.bone),
  },
  MENU: {
    ...{ left: 1200, top: 580, width: 260, height: 370 },
    draw: board(
      ["HEUTE", "SUPPE", "-", "MORGEN", "RESTE"],
      palette.signboard,
      palette.bone,
    ),
  },
  SCRAP: {
    ...{ left: 1480, top: 580, width: 520, height: 170 },
    draw: board(["ALLES MUSS WEG"], palette.sand, palette.ink),
  },
  COLD: {
    ...{ left: 1480, top: 770, width: 300, height: 170 },
    draw: board(["-40"], "#dff6fb", "#1d5f86"),
  },
} satisfies Record<string, Piece>;

export type WallArt = keyof typeof pieces;

/** All of it is on one sheet, which costs a single draw call. */
const sheet: Drawing = {
  width: sheetWidth,
  height: sheetHeight,
  draw(context) {
    for (const { left, top, width, height, draw } of Object.values(pieces)) {
      context.save();
      context.translate(left, top);
      draw(context, width, height);
      context.restore();
    }
  },
};
const paint = cel("#ffffff", { drawing: sheet });

function cutOut(piece: Piece, width: number): BufferGeometry {
  const panel = createPanel(width, (width * piece.height) / piece.width);
  const uv = panel.getAttribute("uv");
  for (let point = 0; point < uv.count; point++) {
    const x = piece.left + uv.getX(point) * piece.width;
    const y = piece.top + (1 - uv.getY(point)) * piece.height;
    uv.setXY(point, x / sheetWidth, 1 - y / sheetHeight);
  }
  return panel;
}

/** Sticks it to a wall that faces the street. */
export function addWallArt(
  parent: Object3D,
  name: WallArt,
  width: number,
  position: Position,
  tilt = 0,
): Part {
  const art = addDecal(parent, cutOut(pieces[name], width), paint, position);
  art.rotation.z = tilt;
  return art;
}
