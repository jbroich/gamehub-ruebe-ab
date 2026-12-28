import {
  ratRace,
  readRat,
  type Rubbish,
  type Spot,
  type Yard,
} from "../../../shared/minigames/rat-race.ts";
import { bodyRadius } from "../../../shared/movement.ts";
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

const pixelsPerMeter = 64;
const depthScale = 0.78;
const heightScale = 0.7;
const visibleWay = 17;
/** So much of it lies behind the own rat. */
const behind = 5;
const margin = 1.6;

const width = visibleWay * pixelsPerMeter;
const height = toY(ratRace.halfDepth + 0.7);

function toY(z: number, above = 0): number {
  const ground = (z + ratRace.halfDepth + margin) * depthScale;
  return (ground - above * heightScale) * pixelsPerMeter;
}

/** Rattenrennen seen from above. */
export function createFlatRatRace(yard: Yard): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, own } = moment;
      const first = Math.max(...pawns.map(({ x }) => x));
      const left = (pawns[own]?.x ?? first - 3) - behind;
      const sheet: Projection = {
        pixelsPerMeter,
        toX: (x) => (x - left) * pixelsPerMeter,
        toY,
      };
      drawGround(paper, sheet, left);
      const isVisible = ({ x }: { x: number }) =>
        x > left - 2 && x < left + visibleWay + 2;
      for (const spot of yard.spots) {
        if (isVisible(spot)) drawSpot(paper, sheet, spot);
      }
      const things = [
        ...yard.rubbish.filter(isVisible).map((thing) => ({
          order: thing.z,
          draw: () => drawRubbish(paper, sheet, thing),
        })),
        ...pawns.map((pawn, position) => ({
          order: pawn.z,
          draw: () => drawRat(paper, sheet, moment, position),
        })),
      ].toSorted((one, other) => one.order - other.order);
      for (const thing of things) thing.draw();
    },
  };
}

function drawGround(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  left: number,
): void {
  paper.fillStyle = "#4b6f72";
  paper.fillRect(0, 0, width, height);
  paper.fillStyle = "#7a3f38";
  paper.fillRect(0, 0, width, toY(-ratRace.halfDepth - 0.6));
  paper.strokeStyle = "#2c484d";
  paper.lineWidth = 3;
  // Without any lines, nobody would see how fast it goes.
  for (let x = Math.ceil(left / 2) * 2; x < left + visibleWay; x += 2) {
    const top = toY(-ratRace.halfDepth);
    drawLine(paper, toX(x), top, toX(x - 0.3), toY(ratRace.halfDepth));
  }
  for (const [place, color] of [
    [1, flatBone],
    [ratRace.length, flatAcid],
  ] as const) {
    paper.strokeStyle = color;
    paper.lineWidth = 14;
    const [top, bottom] = [toY(-ratRace.halfDepth), toY(ratRace.halfDepth)];
    drawLine(paper, toX(place), top, toX(place), bottom);
  }
}

function drawSpot(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  { kind, x, z }: Spot,
): void {
  const isFood = kind === "FOOD";
  const radius = isFood ? 0.45 : ratRace.grease.radius;
  paper.beginPath();
  paper.ellipse(
    toX(x),
    toY(z),
    radius * pixelsPerMeter,
    radius * depthScale * pixelsPerMeter,
    0,
    0,
    2 * Math.PI,
  );
  paper.fillStyle = isFood ? flatAcid : "#8a7016";
  paper.fill();
  paper.lineWidth = 4;
  paper.strokeStyle = isFood ? "#a9c83c" : flatInk;
  paper.stroke();
}

const colors: Record<Rubbish["kind"], readonly [string, string]> = {
  BIN: ["#2f7f55", "#235f41"],
  BAG: ["#4a4258", "#2f2a3a"],
  FENCE: ["#cf9450", "#93612c"],
};

function drawRubbish(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  { kind, x, z, halfWidth, halfDepth, height: top }: Rubbish,
): void {
  const [light, dark] = colors[kind];
  const left = toX(x - halfWidth);
  const across = 2 * halfWidth * pixelsPerMeter;
  const back = toY(z - halfDepth, top);
  const front = toY(z + halfDepth, top);
  const bottom = toY(z + halfDepth);
  paper.lineWidth = 4;
  paper.strokeStyle = flatInk;
  paper.fillStyle = light;
  paper.fillRect(left, back, across, front - back);
  paper.strokeRect(left, back, across, front - back);
  paper.fillStyle = dark;
  paper.fillRect(left, front, across, bottom - front);
  paper.strokeRect(left, front, across, bottom - front);
}

function drawRat(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  moment: FlatMoment,
  position: number,
): void {
  const pawn = moment.pawns[position];
  if (!pawn) return;
  const { madness, appetite } = readRat(pawn);
  paper.save();
  paper.translate(sheet.toX(pawn.x), sheet.toY(pawn.z, pawn.y));
  paper.rotate(Math.atan2(pawn.facingZ * depthScale, pawn.facingX));
  paper.beginPath();
  const long = 0.85 * pixelsPerMeter;
  paper.ellipse(0, 0, long, 0.45 * pixelsPerMeter, 0, 0, 2 * Math.PI);
  paper.fillStyle = madness > 0 ? "#b0402a" : "#8a7566";
  paper.fill();
  paper.lineWidth = 4;
  paper.strokeStyle = appetite > 0 ? "#a9c83c" : flatInk;
  paper.stroke();
  drawLine(paper, -long, 0, -long - 0.6 * pixelsPerMeter, 0);
  paper.restore();
  drawFlatPawn(paper, sheet, moment, position, 0);
  // The nose says where it goes.
  paper.beginPath();
  const nose = 0.85 + bodyRadius * 0.1;
  paper.arc(
    sheet.toX(pawn.x + pawn.facingX * nose),
    sheet.toY(pawn.z + pawn.facingZ * nose, pawn.y),
    7,
    0,
    2 * Math.PI,
  );
  paper.fillStyle = "#e09a90";
  paper.fill();
}
