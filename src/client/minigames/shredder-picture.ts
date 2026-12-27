import { shredder, type BeltItem } from "../../shared/minigames/shredder.ts";
import {
  bodyRadius,
  hasFallen,
  shoveCoolDown,
  type Pawn,
} from "../../shared/movement.ts";

export interface Picture {
  pawns: readonly Pawn[];
  /** Whose pawns they are, in the same order. */
  figures: readonly number[];
  names: readonly string[];
  /** The position of the own pawn, or -1. */
  own: number;
  items: readonly BeltItem[];
  /** How far the belt has moved. */
  distance: number;
  /** In meters per second. */
  speed: number;
  /** In big letters, if there is something to say. */
  announcement: string;
}

const pixelsPerMeter = 64;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.72;
const heightScale = 0.7;
const railWidth = 0.4 * pixelsPerMeter;
/** Room for the blades. */
const top = 1.8 * pixelsPerMeter;

/** The belt gets wider with more figures, see `Belt.halfWidth`. */
export function measurePicture(halfWidth: number) {
  return {
    width: 2 * (halfWidth * pixelsPerMeter + railWidth),
    height: toY(shredder.entryZ),
  };
}

/** In the order of the figures: Knarz, Zunder, Baron and Splitter. */
const colors = ["#c98a3a", "#e5341c", "#8d5ab5", "#7da33c"];
const ink = "#120d18";
const bone = "#efe4c8";
const acid = "#f4d01c";
const steel = "#8fa3ad";
/** Between two seams of the belt, in meters. */
const slat = 0.75;
/** For so many steps, the arm of whoever shoves is visible. */
const visibleShove = 6;
const chips = 14;

function toX({ canvas }: CanvasRenderingContext2D, x: number): number {
  return canvas.width / 2 + x * pixelsPerMeter;
}

function toY(z: number, height = 0): number {
  const ground = (z + shredder.halfDepth) * depthScale;
  return top + (ground - height * heightScale) * pixelsPerMeter;
}

export function drawShredder(
  paper: CanvasRenderingContext2D,
  picture: Picture,
): void {
  drawBelt(paper, picture.distance);
  drawBlades(paper, picture.distance);
  // Whoever is further away comes first. Whoever stands on a crate has to come
  // after it, even at its far end.
  const things = [
    ...picture.items.map((item) => ({
      order: item.z,
      draw: () => drawItem(paper, item, picture.distance),
    })),
    ...picture.pawns.map((pawn, position) => ({
      order: pawn.y > bodyRadius ? pawn.z + 2 * bodyRadius : pawn.z,
      draw: () => drawPawn(paper, pawn, position, picture),
    })),
  ];
  things.sort((one, other) => one.order - other.order);
  for (const thing of things) thing.draw();
  drawTexts(paper, picture);
}

function drawBelt(paper: CanvasRenderingContext2D, distance: number): void {
  const { width, height } = paper.canvas;
  paper.fillStyle = "#4a3f55";
  paper.fillRect(0, 0, width, height);
  // Nobody gets further than here, only crates come from behind it.
  paper.fillStyle = "#372e42";
  paper.fillRect(0, toY(shredder.halfDepth), width, height);
  paper.strokeStyle = "#2a2136";
  paper.lineWidth = 3;
  const first = -shredder.halfDepth - (distance % slat);
  for (let z = first; z < shredder.entryZ; z += slat) {
    drawLine(paper, railWidth, toY(z), width, toY(z));
  }
  paper.strokeStyle = acid;
  paper.lineWidth = 6;
  paper.setLineDash([18, 14]);
  drawLine(paper, 0, toY(shredder.halfDepth), width, toY(shredder.halfDepth));
  paper.setLineDash([]);
  for (const x of [0, width - railWidth]) {
    paper.fillStyle = ink;
    paper.fillRect(x, 0, railWidth, height);
    paper.fillStyle = acid;
    for (let y = 0; y < height; y += 48) {
      paper.fillRect(x + 4, y, railWidth - 8, 24);
    }
  }
}

function drawBlades(paper: CanvasRenderingContext2D, distance: number): void {
  const bottom = toY(-shredder.halfDepth);
  paper.fillStyle = "#8c1a10";
  paper.fillRect(0, 0, paper.canvas.width, bottom);
  // They turn as fast as the belt.
  const reach = 0.5 + 0.5 * Math.abs(Math.sin(distance * 4));
  paper.lineWidth = 4;
  paper.strokeStyle = ink;
  const count = 8;
  const width = (paper.canvas.width - 2 * railWidth) / count;
  for (let blade = 0; blade < count; blade++) {
    const left = railWidth + blade * width;
    const share = blade % 2 === 0 ? reach : 1.5 - reach;
    paper.beginPath();
    paper.moveTo(left + 4, bottom - top * 0.8);
    paper.lineTo(left + width - 4, bottom - top * 0.8);
    paper.lineTo(left + width / 2, bottom - top * 0.8 + top * 0.8 * share);
    paper.closePath();
    paper.fillStyle = steel;
    paper.fill();
    paper.stroke();
  }
}

function drawItem(
  paper: CanvasRenderingContext2D,
  item: BeltItem,
  distance: number,
): void {
  const isBarrel = item.kind === "BARREL";
  const left = toX(paper, item.x - item.halfWidth);
  const width = 2 * item.halfWidth * pixelsPerMeter;
  const back = toY(item.z - item.halfDepth, item.height);
  const front = toY(item.z + item.halfDepth, item.height);
  const bottom = toY(item.z + item.halfDepth);
  paper.lineWidth = 4;
  paper.strokeStyle = ink;
  paper.fillStyle = isBarrel ? "#2f94a8" : "#cf9450";
  paper.fillRect(left, back, width, front - back);
  paper.fillStyle = isBarrel ? "#1d6575" : "#93612c";
  paper.fillRect(left, front, width, bottom - front);
  paper.strokeRect(left, back, width, front - back);
  paper.strokeRect(left, front, width, bottom - front);
  if (isBarrel) {
    // A seam that runs across the barrel shows that it rolls.
    const turn = (distance * shredder.barrelSpeed) % 1;
    const seam = bottom - turn * (bottom - back);
    drawLine(paper, left, seam, left + width, seam);
  } else {
    const middle = (front + bottom) / 2;
    drawLine(paper, left, middle, left + width, middle);
  }
}

function drawPawn(
  paper: CanvasRenderingContext2D,
  pawn: Pawn,
  position: number,
  { figures, names, own, items }: Picture,
): void {
  const color = colors[figures[position] ?? 0] ?? bone;
  if (hasFallen(pawn)) return drawChips(paper, pawn, color);
  const x = toX(paper, pawn.x);
  const y = toY(pawn.z, pawn.y);
  const radius = bodyRadius * pixelsPerMeter;
  // The shadow shows where a jump ends.
  const below = items.find(
    (item) =>
      Math.abs(pawn.x - item.x) <= item.halfWidth &&
      Math.abs(pawn.z - item.z) <= item.halfDepth &&
      item.height <= pawn.y,
  );
  drawCircle(paper, x, toY(pawn.z, below?.height), radius, "#0007");
  if (pawn.shoveCoolDownSteps > shoveCoolDown - visibleShove) {
    const reach = 1.3 * radius;
    const handX = x + pawn.facingX * reach;
    drawCircle(paper, handX, y + pawn.facingZ * reach, radius / 2, bone);
  }
  drawCircle(paper, x, y, radius, color);
  paper.lineWidth = 5;
  paper.strokeStyle = pawn.staggerSteps > 0 ? acid : ink;
  paper.stroke();
  const faceX = x + (pawn.facingX * radius) / 2;
  drawCircle(paper, faceX, y + (pawn.facingZ * radius) / 2, radius / 3, ink);
  const name = names[position] ?? "";
  write(paper, position === own ? `${name} (du)` : name, x, y - radius - 8, 20);
}

/** What the blades leave. The deeper the pawn has fallen, the further it flies. */
function drawChips(
  paper: CanvasRenderingContext2D,
  pawn: Pawn,
  color: string,
): void {
  const age = Math.min(1, -pawn.y / 20);
  if (age === 1) return;
  paper.fillStyle = color;
  for (let chip = 0; chip < chips; chip++) {
    const angle = (2 * Math.PI * chip) / chips;
    const reach = Math.sqrt(age) * (1 + (chip % 3)) * pixelsPerMeter;
    paper.save();
    paper.translate(
      toX(paper, pawn.x) + Math.cos(angle) * reach,
      toY(pawn.z) + Math.sin(angle) * reach,
    );
    paper.rotate(angle + age * 8);
    paper.fillRect(-9, -5, 18, 10);
    paper.restore();
  }
}

function drawTexts(
  paper: CanvasRenderingContext2D,
  { speed, announcement }: Picture,
): void {
  const { width, height } = paper.canvas;
  const kilometersPerHour = (speed * 3.6).toFixed(0);
  write(paper, `Band: ${kilometersPerHour} km/h`, width / 2, 30, 24);
  if (announcement) write(paper, announcement, width / 2, height / 2, 140);
}

function write(
  paper: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
): void {
  paper.font = `900 ${size}px "Londrina Solid", sans-serif`;
  paper.textAlign = "center";
  paper.lineJoin = "round";
  paper.lineWidth = size / 5;
  paper.strokeStyle = ink;
  paper.strokeText(text, x, y);
  paper.fillStyle = bone;
  paper.fillText(text, x, y);
}

function drawLine(
  paper: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): void {
  paper.beginPath();
  paper.moveTo(fromX, fromY);
  paper.lineTo(toX, toY);
  paper.stroke();
}

function drawCircle(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  paper.beginPath();
  paper.arc(x, y, radius, 0, 2 * Math.PI);
  paper.fillStyle = color;
  paper.fill();
}
