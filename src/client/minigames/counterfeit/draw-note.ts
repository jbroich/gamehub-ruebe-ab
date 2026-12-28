import type { Flaw } from "../../../shared/minigames/counterfeit.ts";
import { writeStencil } from "../../scene/shapes/stencil.ts";

/** The size in which a note is drawn. Everything in here counts from it. */
export const noteSize = { width: 1024, height: 512 } as const;

const paper = "#d3dcb0";
const pale = "#b9c795";
const print = "#1f3f33";
const ink = "#120d18";
const leaf = "#7fae4a";
const darkLeaf = "#4f7f34";

type Paper = CanvasRenderingContext2D;
type Point = readonly [x: number, y: number];

/**
 * Twenty Kohle, the only money the market takes. A fake differs from a real one
 * in exactly one thing, and never in its color.
 */
export function drawNote(context: Paper, flaw?: Flaw): void {
  const { width, height } = noteSize;
  context.save();
  context.fillStyle = paper;
  context.fillRect(0, 0, width, height);
  drawWaves(context);
  context.strokeStyle = print;
  context.lineWidth = 14;
  context.strokeRect(16, 16, width - 32, height - 32);
  context.lineWidth = 4;
  context.strokeRect(32, 32, width - 64, height - 64);
  drawCorners(context, flaw === "NUMBER");
  if (flaw !== "STRIP") drawStrip(context);
  drawPortrait(context, flaw);
  drawTexts(context, flaw);
  drawSeal(context, flaw === "SEAL");
  context.restore();
}

function drawWaves(context: Paper): void {
  context.strokeStyle = pale;
  context.lineWidth = 5;
  for (let row = 0; row < 13; row++) {
    context.beginPath();
    for (let x = 32; x <= noteSize.width - 32; x += 16) {
      const y = 50 + row * 34 + 11 * Math.sin(x / 38 + row * 0.9);
      context.lineTo(x, y);
    }
    context.stroke();
  }
}

/** The same number four times, unless somebody was careless. */
function drawCorners(context: Paper, isWrong: boolean): void {
  const { width, height } = noteSize;
  for (const [x, y, isLast] of [
    [92, 54, false],
    [width - 92, 54, false],
    [92, height - 110, false],
    [width - 92, height - 110, true],
  ] as const) {
    context.fillStyle = paper;
    context.fillRect(x - 54, y - 12, 108, 80);
    context.strokeStyle = print;
    const text = isWrong && isLast ? "50" : "20";
    writeStencil(context, text, { x, y, height: 56, weight: 0.21 });
  }
}

/** Runs through the paper of every real note. */
function drawStrip(context: Paper): void {
  context.fillStyle = print;
  const [x, wide] = [466, 26];
  for (let piece = 0; piece < 7; piece++) {
    context.fillRect(x, 42 + piece * 62, wide, 40);
  }
}

function drawTexts(context: Paper, flaw?: Flaw): void {
  context.strokeStyle = print;
  const x = 738;
  writeStencil(context, "GROSSMARKTBANK", { x: 684, y: 62, height: 28 });
  const name = flaw === "NAME" ? "KOLHE" : "KOHLE";
  writeStencil(context, name, { x, y: 136, height: 96, weight: 0.22 });
  const word = flaw === "WORD" ? "ZWANZICH" : "ZWANZIG";
  writeStencil(context, word, { x, y: 272, height: 54, weight: 0.2 });
  // Somebody important has signed it, three times a second.
  context.lineWidth = 6;
  context.beginPath();
  for (let step = 0; step <= 40; step++) {
    const across = 532 + step * 4.6;
    const swing = 21 * Math.sin(step * 0.95) * (1 - step / 55);
    context.lineTo(across, 418 + swing);
  }
  context.stroke();
}

/** Ten points and a hole. Nobody counts them, but a star looks different. */
function drawSeal(context: Paper, isWrong: boolean): void {
  const [x, y] = [796, 410];
  const points = isWrong ? 5 : 10;
  context.fillStyle = print;
  context.beginPath();
  for (let corner = 0; corner < 2 * points; corner++) {
    const angle = (corner * Math.PI) / points - Math.PI / 2;
    const reach = corner % 2 ? (isWrong ? 24 : 40) : 58;
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  context.closePath();
  context.fill();
  if (isWrong) return;
  fillCircle(context, [x, y], 24, paper);
  fillCircle(context, [x, y], 11, print);
}

/** The founder of the bank. A cabbage of the old school. */
function drawPortrait(context: Paper, flaw?: Flaw): void {
  context.save();
  context.translate(300, 262);
  fillEllipse(context, 150, 196, "#e6ecc8");
  context.lineWidth = 9;
  context.strokeStyle = print;
  context.stroke();
  context.beginPath();
  context.ellipse(0, 0, 146, 192, 0, 0, 2 * Math.PI);
  context.clip();
  // Shoulders in a coat
  fillShape(context, print, [
    [-150, 200],
    [-120, 138],
    [-40, 112],
    [40, 112],
    [120, 138],
    [150, 200],
  ]);
  fillShape(context, paper, [
    [-30, 112],
    [30, 112],
    [0, 176],
  ]);
  drawHead(context);
  drawFace(context, flaw);
  context.restore();
}

function drawHead(context: Paper): void {
  context.lineWidth = 7;
  context.strokeStyle = ink;
  context.lineJoin = "round";
  for (const side of [-1, 1]) {
    // Outer leaves
    fillShape(context, darkLeaf, [
      [side * 30, -128],
      [side * 104, -122],
      [side * 132, -50],
      [side * 122, 30],
      [side * 84, 92],
      [side * 30, 100],
    ]);
    context.stroke();
  }
  context.beginPath();
  context.ellipse(0, -12, 98, 116, 0, 0, 2 * Math.PI);
  context.fillStyle = leaf;
  context.fill();
  context.stroke();
  context.lineWidth = 5;
  context.strokeStyle = darkLeaf;
  for (const [from, bend, to] of [
    [
      [0, -128],
      [0, -100],
      [0, -72],
    ],
    [
      [-6, -98],
      [-40, -104],
      [-64, -78],
    ],
    [
      [6, -98],
      [40, -104],
      [64, -78],
    ],
    [
      [-88, 10],
      [-72, 40],
      [-66, 66],
    ],
    [
      [88, 10],
      [72, 40],
      [66, 66],
    ],
  ] as const) {
    context.beginPath();
    context.moveTo(from[0], from[1]);
    context.quadraticCurveTo(bend[0], bend[1], to[0], to[1]);
    context.stroke();
  }
}

function drawFace(context: Paper, flaw?: Flaw): void {
  const monocleSide = flaw === "MONOCLE" ? -1 : 1;
  context.strokeStyle = ink;
  for (const side of [-1, 1]) {
    // Small eyes below heavy brows, as everywhere in this market
    fillCircle(context, [side * 38, -30], 17, "#f4f0d8");
    fillCircle(context, [side * 36, -27], 8, ink);
    fillShape(context, ink, [
      [side * 10, -46],
      [side * 66, -64],
      [side * 70, -48],
      [side * 12, -30],
    ]);
  }
  context.lineWidth = 8;
  context.beginPath();
  context.arc(monocleSide * 38, -28, 30, 0, 2 * Math.PI);
  context.stroke();
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(monocleSide * 64, -14);
  context.quadraticCurveTo(monocleSide * 88, 50, monocleSide * 62, 116);
  context.stroke();
  fillShape(context, darkLeaf, [
    [-14, 12],
    [0, -14],
    [14, 12],
  ]);
  if (flaw === "TONGUE") {
    context.beginPath();
    context.ellipse(0, 76, 17, 27, 0, 0, 2 * Math.PI);
    context.fillStyle = "#c9402a";
    context.fill();
    context.lineWidth = 5;
    context.stroke();
  }
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(-26, 58);
  context.lineTo(26, 58);
  context.stroke();
  // His pride, with both ends up
  const tip = flaw === "MOUSTACHE" ? 78 : 4;
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(0, 26);
    context.quadraticCurveTo(side * 40, 22, side * 76, tip);
    context.quadraticCurveTo(side * 52, 56, 0, 46);
    context.closePath();
    context.fillStyle = ink;
    context.fill();
  }
}

/** What happened to a note before it came here. Says nothing about it. */
export function drawWear(context: Paper, wear: number): void {
  context.save();
  switch (wear) {
    case 0:
      // Somebody put a cup on it.
      context.strokeStyle = "rgba(110, 70, 30, 0.5)";
      context.lineWidth = 13;
      context.beginPath();
      context.arc(610, 330, 92, 0.4, 5.6);
      context.stroke();
      break;
    case 1:
      // A corner is folded over.
      fillShape(context, "#97a673", [
        [0, 0],
        [96, 0],
        [0, 78],
      ]);
      context.strokeStyle = ink;
      context.lineWidth = 6;
      context.stroke();
      break;
    case 2:
      // Torn once, and mended.
      context.strokeStyle = "rgba(18, 13, 24, 0.55)";
      context.lineWidth = 5;
      context.beginPath();
      for (const [x, y] of [
        [440, 512],
        [452, 452],
        [430, 404],
        [446, 350],
      ] as const) {
        context.lineTo(x, y);
      }
      context.stroke();
      context.translate(442, 432);
      context.rotate(0.12);
      context.fillStyle = "rgba(240, 226, 170, 0.75)";
      context.fillRect(-74, -22, 148, 44);
      break;
    default:
      for (const [x, y, radius] of [
        [560, 250, 17],
        [598, 268, 9],
        [905, 214, 22],
        [146, 254, 13],
        [168, 280, 7],
      ] as const) {
        fillCircle(context, [x, y], radius, "rgba(90, 60, 30, 0.5)");
      }
  }
  context.restore();
}

function fillShape(
  context: Paper,
  color: string,
  corners: readonly Point[],
): void {
  context.beginPath();
  for (const [x, y] of corners) context.lineTo(x, y);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function fillEllipse(
  context: Paper,
  width: number,
  height: number,
  color: string,
): void {
  context.beginPath();
  context.ellipse(0, 0, width, height, 0, 0, 2 * Math.PI);
  context.fillStyle = color;
  context.fill();
}

function fillCircle(
  context: Paper,
  [x, y]: Point,
  radius: number,
  color: string,
): void {
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fillStyle = color;
  context.fill();
}
