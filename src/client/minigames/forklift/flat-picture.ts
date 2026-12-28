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

type Sheet = Projection & { readonly width: number; readonly height: number };

function createSheet({ halfWidth, halfDepth }: CrateYard): Sheet {
  const toY = (z: number, above = 0) => {
    const ground = (z + halfDepth) * depthScale + top;
    return (ground - above * heightScale) * pixelsPerMeter;
  };
  return {
    pixelsPerMeter,
    toX: (x) => (x + halfWidth + margin) * pixelsPerMeter,
    toY,
    width: 2 * (halfWidth + margin) * pixelsPerMeter,
    height: toY(halfDepth + margin),
  };
}
/** Light and dark, like everything about these two teams. */
const paints = [flatAcid, "#27506a"] as const;

/** Staplerfahrer seen from above. */
export function createFlatForklift(yard: CrateYard): FlatPicture {
  const sheet = createSheet(yard);
  return {
    width: sheet.width,
    height: sheet.height,
    draw(paper, moment) {
      const { pawns } = moment;
      const { crews } = yard.details;
      const { crates, forks, hands } = yard.readState(pawns);
      drawGround(paper, sheet, yard);
      const carriers = crews.map(([, , carrier = -1]) => pawns[carrier]);
      const things = [
        ...crates.map((crate) => ({
          order: crate.z,
          draw: () => drawCrate(paper, sheet, crate, 0),
        })),
        ...crews.flatMap(([driver = -1], team) => {
          const car = pawns[driver];
          const fork = forks[team];
          if (!car || !fork) return [];
          const place = placeOn(car, forklift.fork.ahead);
          const color = paints[team] ?? flatBone;
          return [
            { order: car.z, draw: () => drawCar(paper, sheet, car, color) },
            {
              order: place.z + 1,
              draw: () => {
                if (fork.load === undefined) return;
                drawCrate(paper, sheet, place, fork.height);
              },
            },
          ];
        }),
        ...carriers.flatMap((carrier, team) =>
          carrier && hands[team] !== undefined
            ? [
                {
                  order: carrier.z + 1,
                  draw: () => drawCrate(paper, sheet, carrier, 1.3),
                },
              ]
            : [],
        ),
        ...pawns.map((pawn, position) => ({
          order: pawn.z + 0.1,
          draw: () => drawFlatPawn(paper, sheet, moment, position, 0),
        })),
      ].toSorted((one, other) => one.order - other.order);
      for (const thing of things) thing.draw();
    },
  };
}

function drawGround(
  paper: CanvasRenderingContext2D,
  { toX, toY, width, height }: Sheet,
  { halfWidth, halfDepth, zoneX, slots }: CrateYard,
): void {
  paper.fillStyle = "#4b6f72";
  paper.fillRect(0, 0, width, height);
  const [back, front] = [toY(-halfDepth), toY(halfDepth)];
  const zoneWidth = (halfWidth - zoneX) * pixelsPerMeter;
  paper.fillStyle = "#8fa69c";
  paper.fillRect(toX(-halfWidth), back, zoneWidth, front - back);
  paper.fillStyle = "#2d4a58";
  paper.fillRect(toX(zoneX), back, zoneWidth, front - back);
  paper.lineWidth = 4;
  paper.strokeStyle = "#7f9a96";
  for (const { x, z } of slots.flat()) {
    const size = pixelsPerMeter;
    const corner = [toX(x - 0.5), toY(z - 0.5)] as const;
    paper.strokeRect(...corner, size, size * depthScale);
  }
  paper.lineWidth = 8;
  paper.strokeStyle = flatBone;
  for (const x of [-zoneX, zoneX]) {
    drawLine(paper, toX(x), back, toX(x), front);
  }
  paper.strokeStyle = flatInk;
  const across = 2 * halfWidth * pixelsPerMeter;
  paper.strokeRect(toX(-halfWidth), back, across, front - back);
}

function drawCrate(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Sheet,
  { x, z }: Pick<Crate, "x" | "z">,
  bottom: number,
): void {
  const { half, height: tall } = forklift.crate;
  const left = toX(x - half);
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
  { toX, toY }: Sheet,
  car: Pawn,
  color: string,
): void {
  paper.save();
  paper.translate(toX(car.x), toY(car.z));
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
