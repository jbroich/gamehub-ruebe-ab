import {
  type Belt,
  shredder,
  type BeltItem,
} from "../../../shared/minigames/shredder.ts";
import { bodyRadius, type Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 64;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.72;
const heightScale = 0.7;
const railWidth = 0.4 * pixelsPerMeter;
/** Room for the blades. */
const top = 1.8 * pixelsPerMeter;

const steel = "#8fa3ad";
/** Between two seams of the belt, in meters. */
const slat = 0.75;

const pictureHeight = toY(shredder.entryZ);

function toY(z: number, height = 0): number {
  const ground = (z + shredder.halfDepth) * depthScale;
  return top + (ground - height * heightScale) * pixelsPerMeter;
}

/** The belt from above, as wide as it is in this round. */
interface Sheet extends Projection {
  readonly width: number;
  readonly halfWidth: number;
}

/** Häcksler seen from above. */
export function createFlatShredder(belt: Belt): FlatPicture {
  const { halfWidth } = belt;
  const sheet: Sheet = {
    halfWidth,
    width: 2 * (halfWidth * pixelsPerMeter + railWidth),
    pixelsPerMeter,
    toX: (x) => railWidth + (x + halfWidth) * pixelsPerMeter,
    toY,
  };
  return {
    width: sheet.width,
    height: pictureHeight,
    draw(paper, moment) {
      const distance = belt.distanceAt(moment.step);
      const items = belt.itemsAt(moment.step);
      drawBelt(paper, sheet, distance);
      drawBlades(paper, sheet, distance);
      // Whoever is further away comes first. Whoever stands on a crate has to
      // come after it, even at its far end.
      const things = [
        ...items.map((item) => ({
          order: item.z,
          draw: () => drawItem(paper, sheet, item, distance),
        })),
        ...moment.pawns.map((pawn, position) => ({
          order: pawn.y > bodyRadius ? pawn.z + 2 * bodyRadius : pawn.z,
          draw: () =>
            drawFlatPawn(
              paper,
              sheet,
              moment,
              position,
              findGround(items, pawn),
            ),
        })),
      ];
      things.sort((one, other) => one.order - other.order);
      for (const thing of things) thing.draw();
    },
  };
}

/** The height of the belt, or of the crate below a pawn. */
export function findGround(items: readonly BeltItem[], pawn: Pawn): number {
  const below = items.find(
    (item) =>
      Math.abs(pawn.x - item.x) <= item.halfWidth &&
      Math.abs(pawn.z - item.z) <= item.halfDepth &&
      item.height <= pawn.y,
  );
  return below?.height ?? 0;
}

function drawBelt(
  paper: CanvasRenderingContext2D,
  { width, halfWidth, toX }: Sheet,
  distance: number,
): void {
  const height = pictureHeight;
  paper.fillStyle = "#4a3f55";
  paper.fillRect(0, 0, width, height);
  // Nobody gets further than here, only crates come from behind it.
  paper.fillStyle = "#372e42";
  paper.fillRect(0, toY(shredder.halfDepth), width, height);
  paper.strokeStyle = "#2a2136";
  paper.lineWidth = 3;
  const first = -shredder.halfDepth - (distance % slat);
  for (let z = first; z < shredder.entryZ; z += slat) {
    drawLine(paper, toX(-halfWidth), toY(z), width, toY(z));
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

function drawBlades(
  paper: CanvasRenderingContext2D,
  sheet: Sheet,
  distance: number,
): void {
  const bottom = toY(-shredder.halfDepth);
  paper.fillStyle = "#8c1a10";
  paper.fillRect(0, 0, sheet.width, bottom);
  // They turn as fast as the belt.
  const reach = 0.5 + 0.5 * Math.abs(Math.sin(distance * 4));
  paper.lineWidth = 4;
  paper.strokeStyle = ink;
  const length = 2 * sheet.halfWidth * pixelsPerMeter;
  const count = Math.round(length / 48);
  const width = length / count;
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
  { toX }: Sheet,
  item: BeltItem,
  distance: number,
): void {
  const isBarrel = item.kind === "BARREL";
  const left = toX(item.x - item.halfWidth);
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
