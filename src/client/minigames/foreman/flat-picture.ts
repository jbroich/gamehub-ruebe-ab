import {
  type BeltThing,
  findLane,
  findLaneZ,
  foreman,
  frontX,
  type GoodsKind,
  type Shift,
} from "../../../shared/minigames/foreman.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 64;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.78;
const heightScale = 0.62;
const halfDepth = (foreman.laneCount * foreman.laneWidth) / 2;
/** Everything from the container up to right behind the cabins. */
const [leftX, rightX] = [-7.4, 9.9];
const railWidth = 20;
/** Room for the cabins above the belt. */
const top = 2.5 * pixelsPerMeter;
const pictureWidth = Math.round((rightX - leftX) * pixelsPerMeter);
const pictureHeight = Math.round(toY(halfDepth) + 2 * railWidth);
/** Between two seams of the belt, in meters. */
const slat = 0.75;
const endX = -foreman.halfWidth;

function toX(x: number): number {
  return (x - leftX) * pixelsPerMeter;
}

function toY(z: number, height = 0): number {
  const ground = (z + halfDepth) * depthScale;
  return top + (ground - height * heightScale) * pixelsPerMeter;
}

const projection: Projection = { pixelsPerMeter, toX, toY };

const looks: Record<GoodsKind, { top: string; front: string }> = {
  CRATE: { top: "#cf9450", front: "#93612c" },
  BARREL: { top: "#2f94a8", front: "#1d6575" },
  FRIDGE: { top: "#eef2e6", front: "#b9c4b8" },
};

/** Schichtleiter seen from above. */
export function createFlatForeman(shift: Shift): FlatPicture {
  return {
    width: pictureWidth,
    height: pictureHeight,
    draw(paper, moment) {
      const { step, pawns } = moment;
      drawBelt(paper, shift.distanceAt(step));
      const things = shift.thingsAt(step).filter(({ x }) => x > endX - 0.6);
      const leaders = pawns.slice(0, shift.leaderCount);
      leaders.forEach((pawn, cabin) =>
        drawAim(paper, shift, pawn, cabin, step),
      );
      const parts = [
        ...things.map((thing) => ({
          order: thing.z,
          draw: () => drawThing(paper, thing),
        })),
        ...pawns.flatMap((pawn, position) =>
          position < shift.leaderCount
            ? []
            : [
                {
                  // Whoever stands on a crate has to come after it.
                  order: pawn.y > 0.5 ? pawn.z + 0.7 : pawn.z,
                  draw: () => {
                    const ground = findGround(things, pawn);
                    drawFlatPawn(paper, projection, moment, position, ground);
                  },
                },
              ],
        ),
      ];
      parts.sort((one, other) => one.order - other.order);
      for (const part of parts) part.draw();
      leaders.forEach((pawn, cabin) => {
        drawCabin(paper, pawn, shift.storeAt(cabin, step));
        drawFlatPawn(paper, projection, moment, cabin, foreman.cabinHeight);
      });
    },
  };
}

function findGround(things: readonly BeltThing[], pawn: Pawn): number {
  const below = things.find(
    (thing) =>
      thing.y === 0 &&
      !hasFallen(pawn) &&
      Math.abs(pawn.x - thing.x) <= thing.halfWidth &&
      Math.abs(pawn.z - thing.z) <= thing.halfDepth &&
      thing.height <= pawn.y,
  );
  return below?.height ?? 0;
}

function drawBelt(paper: CanvasRenderingContext2D, distance: number): void {
  const [back, front] = [toY(-halfDepth), toY(halfDepth)];
  paper.fillStyle = "#5a3328";
  paper.fillRect(0, 0, pictureWidth, pictureHeight);
  paper.fillStyle = "#4a3f55";
  paper.fillRect(toX(endX), back, pictureWidth, front - back);
  paper.strokeStyle = "#2a2136";
  paper.lineWidth = 3;
  for (let x = endX + slat - (distance % slat); x < rightX; x += slat) {
    drawLine(paper, toX(x), back, toX(x), front);
  }
  paper.strokeStyle = "#ffffff22";
  for (let lane = 1; lane < foreman.laneCount; lane++) {
    const y = toY(findLaneZ(lane) - foreman.laneWidth / 2);
    drawLine(paper, toX(endX), y, pictureWidth, y);
  }
  // The crew never gets any further than here.
  paper.strokeStyle = acid;
  paper.lineWidth = 6;
  paper.setLineDash([18, 14]);
  const barrier = toX(frontX + 0.5);
  drawLine(paper, barrier, back, barrier, front);
  paper.setLineDash([]);
  for (const y of [back - railWidth, front]) {
    paper.fillStyle = ink;
    paper.fillRect(toX(endX), y, pictureWidth, railWidth);
    paper.fillStyle = acid;
    for (let x = toX(endX); x < pictureWidth; x += 48) {
      paper.fillRect(x, y + 4, 24, railWidth - 8);
    }
  }
  drawContainer(paper, back, front);
}

function drawContainer(
  paper: CanvasRenderingContext2D,
  back: number,
  front: number,
): void {
  const width = toX(endX) - 14;
  paper.fillStyle = "#2c1a14";
  paper.fillRect(10, back, width - 10, front - back);
  paper.lineWidth = 12;
  paper.strokeStyle = "#c9402a";
  paper.strokeRect(16, back, width - 22, front - back);
  paper.fillStyle = "#93612c";
  for (let scrap = 0; scrap < 22; scrap++) {
    const x = 34 + ((scrap * 53) % (width - 80));
    const y = back + 20 + ((scrap * 97) % (front - back - 56));
    paper.save();
    paper.translate(x + 14, y + 8);
    paper.rotate(scrap);
    paper.fillRect(-20, -5, 40, 10);
    paper.restore();
  }
}

/** Where the next thing comes down, and whether it may. */
function drawAim(
  paper: CanvasRenderingContext2D,
  shift: Shift,
  pawn: Pawn,
  cabin: number,
  step: number,
): void {
  const lane = findLane(pawn);
  const canDrop = shift.canDrop(cabin, lane, false, step);
  const [x, y] = [toX(pawn.x), toY(findLaneZ(lane))];
  drawBox(paper, x - 34, y - 22, 68, 44, canDrop ? acid : "#e5341c");
  paper.lineWidth = 9;
  paper.strokeStyle = ink;
  if (canDrop) {
    drawLine(paper, x + 20, y, x - 12, y);
    drawLine(paper, x - 20, y, x - 4, y - 13);
    drawLine(paper, x - 20, y, x - 4, y + 13);
  } else {
    drawLine(paper, x - 13, y - 11, x + 13, y + 11);
    drawLine(paper, x + 13, y - 11, x - 13, y + 11);
  }
}

function drawThing(
  paper: CanvasRenderingContext2D,
  { kind, x, y, z, halfWidth, halfDepth, height }: BeltThing,
): void {
  const left = toX(x - halfWidth);
  const width = 2 * halfWidth * pixelsPerMeter;
  if (y > 0) {
    // The shadow grows as long as it falls.
    const share = 1 - Math.min(1, y / foreman.cabinHeight);
    paper.fillStyle = "#0009";
    const depth = 2 * halfDepth * depthScale * pixelsPerMeter * share;
    const wide = width * share;
    paper.fillRect(toX(x) - wide / 2, toY(z) - depth / 2, wide, depth);
  }
  const back = toY(z - halfDepth, y + height);
  const front = toY(z + halfDepth, y + height);
  const bottom = toY(z + halfDepth, y);
  drawBox(paper, left, back, width, front - back, looks[kind].top);
  drawBox(paper, left, front, width, bottom - front, looks[kind].front);
  if (kind === "BARREL") return;
  const seam = front + (bottom - front) * (kind === "FRIDGE" ? 0.35 : 0.5);
  drawLine(paper, left, seam, left + width, seam);
}

function drawCabin(
  paper: CanvasRenderingContext2D,
  { x, y, z }: Pawn,
  store: number,
): void {
  const [middle, floor] = [toX(x), toY(z, y)];
  drawBox(paper, middle - 52, floor - 58, 104, 84, "#b8941a");
  for (let lamp = 0; lamp < foreman.mostStore; lamp++) {
    const isLit = lamp < Math.floor(store);
    paper.fillStyle = isLit ? bone : ink;
    paper.fillRect(middle - 44 + lamp * 18, floor + 32, 14, 12);
  }
}

function drawBox(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
): void {
  paper.fillStyle = color;
  paper.fillRect(x, y, width, height);
  paper.strokeStyle = ink;
  paper.lineWidth = 4;
  paper.strokeRect(x, y, width, height);
}
