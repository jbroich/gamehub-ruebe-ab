import {
  hasLid,
  type Kitchen,
  lastOrder,
  type LastOrderDetails,
  planKitchen,
} from "../../../shared/minigames/last-order.ts";
import {
  drawFlatPawn,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";

const width = 1100;
const height = 640;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.88;
const heightScale = 0.5;
const { counter, crate } = lastOrder;

/** Color and letter, because color alone says nothing to some. */
const foods = [
  { color: "#4f9fc4", letter: "F" },
  { color: "#f4c22a", letter: "K" },
  { color: "#fbf6e8", letter: "E" },
  { color: "#b9752f", letter: "B" },
  { color: "#cf3f24", letter: "W" },
  { color: "#3f8f4a", letter: "S" },
] as const;

type Canvas = CanvasRenderingContext2D;

/** Letzte Bestellung seen from above. */
export function createFlatLastOrder(
  read: () => LastOrderDetails,
  figureCount: number,
): FlatPicture {
  const kitchen = planKitchen(figureCount);
  const pixelsPerMeter =
    width / (2 * (kitchen.halfWidth + 2 * crate.halfDepth) + 0.3);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.5 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const { toX, toY } = paper;
  const size = 0.62 * pixelsPerMeter;
  return {
    width,
    height,
    draw(canvas, moment) {
      const details = read();
      drawKitchen(canvas, kitchen, paper);
      for (const { kind, x, z } of details.loose) {
        drawFood(canvas, kind, toX(x), toY(z), size * 0.8);
      }
      kitchen.counters.forEach((place, position) =>
        drawCounter(canvas, details, position, place, paper, moment.step),
      );
      const { pawns } = moment;
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        drawFlatPawn(canvas, paper, moment, position, 0);
        const pawn = pawns[position];
        const kind = details.carried[position] ?? null;
        if (!pawn || kind === null) continue;
        const y = toY(pawn.z, pawn.y) - 1.25 * pixelsPerMeter;
        drawFood(canvas, kind, toX(pawn.x), y, size);
      }
    },
  };
}

function drawKitchen(
  canvas: Canvas,
  { crates, halfDepth }: Kitchen,
  { toX, toY, pixelsPerMeter }: Projection,
): void {
  const tile = pixelsPerMeter / 1.5;
  for (let x = 0; x < width / tile; x++) {
    for (let y = 0; y < height / tile; y++) {
      canvas.fillStyle = (x + y) % 2 ? "#cfc6a5" : "#4d6f72";
      canvas.fillRect(x * tile, y * tile, tile + 1, tile + 1);
    }
  }
  canvas.fillStyle = "#b9cdbf";
  canvas.fillRect(0, 0, width, toY(-halfDepth - 1));
  crates.forEach(({ x, z, wall }, kind) => {
    const isAtSide = wall !== "BACK";
    const across = isAtSide ? crate.halfDepth : crate.halfWidth;
    const deep = isAtSide ? crate.halfWidth : crate.halfDepth;
    const [left, top] = [toX(x - across), toY(z - deep)];
    const wide = 2 * across * pixelsPerMeter;
    const high = 2 * deep * depthScale * pixelsPerMeter;
    drawBox(canvas, "#c48a4a", left, top, wide, high);
    const size = 0.95 * pixelsPerMeter;
    drawFood(canvas, kind, left + wide / 2, top + high / 2, size);
  });
}

/** Three places on a slip. Gray is what is still missing. */
function drawCounter(
  canvas: Canvas,
  details: LastOrderDetails,
  position: number,
  { x, z }: { x: number; z: number },
  { toX, toY, pixelsPerMeter }: Projection,
  step: number,
): void {
  const wide = 2 * counter.halfWidth * pixelsPerMeter;
  const high = 2 * counter.halfDepth * pixelsPerMeter;
  const left = toX(x) - wide / 2;
  const top = toY(z) - high / 2;
  const isLocked = hasLid(details, position, step);
  drawBox(canvas, isLocked ? "#8f9aa0" : bone, left, top, wide, high);
  const served = details.served[position] ?? [];
  const slot = 0.72 * pixelsPerMeter;
  (details.orders[position] ?? []).forEach((kind, index) => {
    const across = toX(x) + (index - 1) * slot;
    const isMissing = !served.includes(kind);
    drawFood(canvas, kind, across, top + high / 2, slot * 0.86, isMissing);
  });
}

function drawBox(
  canvas: Canvas,
  color: string,
  left: number,
  top: number,
  wide: number,
  high: number,
): void {
  canvas.fillStyle = color;
  canvas.fillRect(left, top, wide, high);
  canvas.lineWidth = 5;
  canvas.strokeStyle = ink;
  canvas.strokeRect(left, top, wide, high);
}

function drawFood(
  canvas: Canvas,
  kind: number,
  x: number,
  y: number,
  size: number,
  isMissing = false,
): void {
  const { color, letter } = foods[kind] ?? foods[0];
  canvas.beginPath();
  canvas.arc(x, y, size / 2, 0, 2 * Math.PI);
  canvas.fillStyle = isMissing ? "#d8cba8" : color;
  canvas.fill();
  canvas.lineWidth = 4;
  canvas.strokeStyle = isMissing ? "#a8977a" : ink;
  canvas.stroke();
  writeFlat(canvas, letter, {
    x,
    y: y + size * 0.27,
    size: size * 0.72,
    color: isMissing ? "#a8977a" : bone,
  });
}
