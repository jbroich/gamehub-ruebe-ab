import {
  findGoalSide,
  findPlateCenter,
  floorHalfWidth,
  isBarrierOpen,
  roomHalfDepth,
  roomHalfWidth,
  shortCircuit,
} from "../../../shared/minigames/short-circuit.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatMoment,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";
import type { Floor } from "./floor.ts";

const pixelsPerMeter = 68;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.7;
const margin = 0.35;
/** Room for the heads in the last row and their names. */
const top = 1.5;

const { plateSize, columnCount, rowCount } = shortCircuit;
const steel = ["#7d8f9c", "#92a5ae"] as const;
const width = 2 * (roomHalfWidth + margin) * pixelsPerMeter;
const height = (2 * roomHalfDepth * depthScale + top + margin) * pixelsPerMeter;

const projection: Projection = {
  pixelsPerMeter,
  toX: (x) => (x + roomHalfWidth + margin) * pixelsPerMeter,
  toY: (z, height = 0) =>
    (top + (z + roomHalfDepth) * depthScale - height * heightScale) *
    pixelsPerMeter,
};
const { toX, toY } = projection;

/** Kurzschluss seen from above. */
export function createFlatShortCircuit(floor: Floor): FlatPicture {
  return {
    width: Math.round(width),
    height: Math.round(height),
    draw(paper, moment) {
      paper.fillStyle = "#34304a";
      paper.fillRect(0, 0, width, height);
      drawMats(paper, floor, moment);
      drawPlates(paper, floor.litAt(moment.seenStep));
      drawBarriers(paper, floor, moment);
      const positions = [...moment.pawns.keys()].toSorted(
        (one, other) =>
          (moment.pawns[one]?.z ?? 0) - (moment.pawns[other]?.z ?? 0),
      );
      for (const position of positions) {
        drawFlatPawn(paper, projection, moment, position, 0);
      }
    },
  };
}

function drawMats(
  paper: CanvasRenderingContext2D,
  { round, isOff }: Floor,
  { step }: FlatMoment,
): void {
  for (const side of [-1, 1]) {
    const left = side < 0 ? -roomHalfWidth : floorHalfWidth;
    paper.fillStyle = "#1f1a28";
    paper.fillRect(
      toX(left),
      toY(-roomHalfDepth),
      shortCircuit.matWidth * pixelsPerMeter,
      toY(roomHalfDepth) - toY(-roomHalfDepth),
    );
    const isGoal = side === findGoalSide(round) && step > round.startsAt;
    if (!isGoal || isOff) continue;
    // An arrow points to where everybody has to go.
    const middle = toX(side * (floorHalfWidth + shortCircuit.matWidth / 2));
    paper.strokeStyle = flatAcid;
    paper.lineWidth = 12;
    for (const z of [-2, 0, 2]) {
      paper.beginPath();
      paper.moveTo(middle - side * 18, toY(z) - 30);
      paper.lineTo(middle + side * 18, toY(z));
      paper.lineTo(middle - side * 18, toY(z) + 30);
      paper.stroke();
    }
  }
}

function drawPlates(
  paper: CanvasRenderingContext2D,
  lit: ReadonlySet<number>,
): void {
  const size = plateSize * pixelsPerMeter;
  for (let plate = 0; plate < columnCount * rowCount; plate++) {
    const { x, z } = findPlateCenter(plate);
    const left = toX(x - plateSize / 2);
    const upper = toY(z - plateSize / 2);
    const isLit = lit.has(plate);
    const isDark = (plate + Math.floor(plate / columnCount)) % 2;
    paper.fillStyle = isLit ? flatAcid : (steel[isDark] ?? steel[0]);
    paper.fillRect(left, upper, size, size * depthScale);
    paper.strokeStyle = flatInk;
    paper.lineWidth = 5;
    paper.strokeRect(left, upper, size, size * depthScale);
    if (!isLit) continue;
    // A sign, because color alone is not enough for everybody.
    const [middle, center] = [toX(x), toY(z)];
    paper.beginPath();
    for (const [across, down] of [
      [10, -36],
      [-20, 5],
      [-3, 5],
      [-10, 36],
      [20, -8],
      [3, -8],
      [22, -36],
    ] as const) {
      paper.lineTo(middle + across, center + down);
    }
    paper.closePath();
    paper.fillStyle = flatInk;
    paper.fill();
  }
}

function drawBarriers(
  paper: CanvasRenderingContext2D,
  { round, isOff }: Floor,
  { step }: FlatMoment,
): void {
  if (isOff || isBarrierOpen(round, step)) return;
  for (const side of [-1, 1]) {
    const x = toX(side * floorHalfWidth);
    paper.lineWidth = 12;
    paper.strokeStyle = "#e5341c";
    drawLine(paper, x, toY(-roomHalfDepth), x, toY(roomHalfDepth));
    paper.strokeStyle = flatBone;
    paper.setLineDash([24, 24]);
    drawLine(paper, x, toY(-roomHalfDepth), x, toY(roomHalfDepth));
    paper.setLineDash([]);
  }
}
