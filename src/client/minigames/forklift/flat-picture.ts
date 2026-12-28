import {
  type Crate,
  type CrateYard,
  forklift,
} from "../../../shared/minigames/forklift.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { placeOn } from "../../../shared/vehicle.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 64;
const depthScale = 0.8;
const heightScale = 0.7;
const margin = 0.5;
const top = 1.8;

const width = 2 * (forklift.halfWidth + margin) * pixelsPerMeter;
const height = toY(forklift.halfDepth + margin);

function toY(z: number, above = 0): number {
  const ground = (z + forklift.halfDepth) * depthScale + top;
  return (ground - above * heightScale) * pixelsPerMeter;
}

const sheet: Projection = {
  pixelsPerMeter,
  toX: (x) => (x + forklift.halfWidth + margin) * pixelsPerMeter,
  toY,
};
/** Light and dark, like everything about these two teams. */
const paints = [flatAcid, "#27506a"] as const;

/** Staplerfahrer seen from above. */
export function createFlatForklift(yard: CrateYard): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns } = moment;
      const { crews } = yard.details;
      const { crates, forks } = yard.readState(pawns);
      drawGround(paper);
      const things = [
        ...crates.map((crate) => ({
          order: crate.z + crate.level,
          draw: () =>
            drawCrate(paper, crate, crate.level * forklift.crate.height),
        })),
        ...crews.flatMap(([driver = -1], team) => {
          const car = pawns[driver];
          const fork = forks[team];
          if (!car || !fork) return [];
          const place = placeOn(car, forklift.fork.ahead);
          return [
            {
              order: car.z,
              draw: () => drawCar(paper, car, paints[team] ?? flatBone),
            },
            {
              order: place.z + (fork.height > 0.8 ? 1 : 0),
              draw: () => drawFork(paper, place, fork),
            },
          ];
        }),
        ...pawns.map((pawn, position) => ({
          order: pawn.z + 0.1,
          draw: () => drawFlatPawn(paper, sheet, moment, position, 0),
        })),
      ].toSorted((one, other) => one.order - other.order);
      for (const thing of things) thing.draw();
    },
  };
}

function drawGround(paper: CanvasRenderingContext2D): void {
  paper.fillStyle = "#4b6f72";
  paper.fillRect(0, 0, width, height);
  const { halfWidth, halfDepth, zoneX } = forklift;
  const [back, front] = [toY(-halfDepth), toY(halfDepth)];
  const zoneWidth = (halfWidth - zoneX) * pixelsPerMeter;
  paper.fillStyle = "#8fa69c";
  paper.fillRect(sheet.toX(-halfWidth), back, zoneWidth, front - back);
  paper.fillStyle = "#2d4a58";
  paper.fillRect(sheet.toX(zoneX), back, zoneWidth, front - back);
  paper.lineWidth = 8;
  paper.strokeStyle = flatBone;
  for (const x of [-zoneX, zoneX]) {
    drawLine(paper, sheet.toX(x), back, sheet.toX(x), front);
  }
  paper.strokeStyle = flatInk;
  const across = 2 * halfWidth * pixelsPerMeter;
  paper.strokeRect(sheet.toX(-halfWidth), back, across, front - back);
}

function drawCrate(
  paper: CanvasRenderingContext2D,
  { x, z }: Pick<Crate, "x" | "z">,
  bottom: number,
): void {
  const { half, height: tall } = forklift.crate;
  const left = sheet.toX(x - half);
  const size = 2 * half * pixelsPerMeter;
  const back = toY(z - half, bottom + tall);
  const front = toY(z + half, bottom + tall);
  const lowest = toY(z + half, bottom);
  paper.lineWidth = 4;
  paper.strokeStyle = flatInk;
  paper.fillStyle = "#cf9450";
  paper.fillRect(left, back, size, front - back);
  paper.strokeRect(left, back, size, front - back);
  paper.fillStyle = "#93612c";
  paper.fillRect(left, front, size, lowest - front);
  paper.strokeRect(left, front, size, lowest - front);
}

function drawCar(
  paper: CanvasRenderingContext2D,
  car: Pawn,
  color: string,
): void {
  paper.save();
  paper.translate(sheet.toX(car.x), toY(car.z));
  paper.scale(1, depthScale);
  paper.rotate(Math.atan2(car.facingZ, car.facingX));
  paper.lineWidth = 5;
  paper.strokeStyle = flatInk;
  paper.fillStyle = color;
  const [long, wide] = [2.1 * pixelsPerMeter, 1.25 * pixelsPerMeter];
  paper.fillRect(-long / 2, -wide / 2, long, wide);
  paper.strokeRect(-long / 2, -wide / 2, long, wide);
  paper.lineWidth = 9;
  for (const side of [-0.3, 0.3]) {
    const across = side * pixelsPerMeter;
    drawLine(paper, long / 2, across, long / 2 + pixelsPerMeter, across);
  }
  paper.restore();
}

function drawFork(
  paper: CanvasRenderingContext2D,
  place: { x: number; z: number },
  fork: { height: number; load: number | undefined },
): void {
  if (fork.load !== undefined) return drawCrate(paper, place, fork.height);
}
