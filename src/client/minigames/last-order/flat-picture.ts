import {
  counters,
  hasServedLast,
  hatches,
  isComplete,
  lastOrder,
  type LastOrderDetails,
  listMissing,
} from "../../../shared/minigames/last-order.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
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
const { halfWidth, halfDepth, counter } = lastOrder;
const pixelsPerMeter = width / (2 * halfWidth + 1.4);

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (z, up = 0) =>
    height * 0.57 + (z * depthScale - up * heightScale) * pixelsPerMeter,
};
const { toX, toY } = paper;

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
export function createFlatLastOrder(read: () => LastOrderDetails): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const details = read();
      drawKitchen(canvas, details);
      for (const { kind, x, z } of details.loose) {
        drawFood(canvas, kind, toX(x), toY(z), 34);
      }
      const { pawns } = moment;
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        drawFlatPawn(canvas, paper, moment, position, 0);
      }
      for (const position of inOrder) {
        const pawn = pawns[position];
        if (!pawn || hasServedLast(details, position)) continue;
        const y = toY(pawn.z, pawn.y) - 92;
        drawSlip(canvas, details, position, toX(pawn.x), y);
      }
    },
  };
}

function drawKitchen(canvas: Canvas, { stock }: LastOrderDetails): void {
  const tile = pixelsPerMeter / 1.5;
  for (let x = 0; x < width / tile; x++) {
    for (let y = 0; y < height / tile; y++) {
      canvas.fillStyle = (x + y) % 2 ? "#cfc6a5" : "#4d6f72";
      canvas.fillRect(x * tile, y * tile, tile + 1, tile + 1);
    }
  }
  canvas.fillStyle = "#b9cdbf";
  canvas.fillRect(0, 0, width, toY(-halfDepth) - 6);
  for (const { x, z } of hatches) {
    canvas.beginPath();
    const reach = lastOrder.serveReach * pixelsPerMeter;
    canvas.ellipse(toX(x), toY(z), reach, reach * depthScale, 0, 0, 7);
    canvas.fillStyle = "#f4d01c88";
    canvas.fill();
    canvas.lineWidth = 6;
    canvas.strokeStyle = acid;
    canvas.stroke();
  }
  counters.forEach(({ x, z }, kind) => {
    const left = toX(x - counter.halfWidth);
    const top = toY(z - counter.halfDepth, counter.height / 2);
    const wide = 2 * counter.halfWidth * pixelsPerMeter;
    const deep = 2 * counter.halfDepth * depthScale * pixelsPerMeter + 14;
    canvas.fillStyle = "#c48a4a";
    canvas.fillRect(left, top, wide, deep);
    canvas.lineWidth = 5;
    canvas.strokeStyle = ink;
    canvas.strokeRect(left, top, wide, deep);
    for (let item = 0; item < (stock[kind] ?? 0); item++) {
      const across = left + wide * (item === 0 ? 0.3 : 0.7);
      drawFood(canvas, kind, across, top + deep / 2, 42);
    }
  });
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
  canvas.fillStyle = isMissing ? "#b5a98a" : color;
  canvas.fill();
  canvas.lineWidth = 4;
  canvas.strokeStyle = isMissing ? "#8a7d60" : ink;
  canvas.stroke();
  writeFlat(canvas, letter, {
    x,
    y: y + size * 0.27,
    size: size * 0.72,
    color: isMissing ? "#d9cfb2" : bone,
  });
}

function drawSlip(
  canvas: Canvas,
  details: LastOrderDetails,
  position: number,
  x: number,
  y: number,
): void {
  const order = details.orders[position] ?? [];
  const missing = listMissing(details, position);
  const [wide, high] = [132, 46];
  canvas.fillStyle = isComplete(details, position) ? acid : bone;
  canvas.fillRect(x - wide / 2, y - high / 2, wide, high);
  canvas.lineWidth = 5;
  canvas.strokeStyle = ink;
  canvas.strokeRect(x - wide / 2, y - high / 2, wide, high);
  order.forEach((kind, slot) => {
    const across = x + (slot - 1) * 42;
    drawFood(canvas, kind, across, y, 36, missing.includes(kind));
  });
}
