import type { Food, Rubbish } from "../../../shared/minigames/backyard.ts";
import {
  ratRace,
  readRat,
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

/** Rattenrennen seen from above. */
export function createFlatRatRace(yard: Yard): FlatPicture {
  const { halfDepth } = yard;
  const toY = (z: number, above = 0) => {
    const ground = (z + halfDepth + margin) * depthScale;
    return (ground - above * heightScale) * pixelsPerMeter;
  };
  const height = toY(halfDepth + 0.7);
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, own, step } = moment;
      const first = Math.max(...pawns.map(({ x }) => x));
      const left = (pawns[own]?.x ?? first - 3) - behind;
      const sheet: Projection = {
        pixelsPerMeter,
        toX: (x) => (x - left) * pixelsPerMeter,
        toY,
      };
      drawGround(paper, sheet, left, halfDepth);
      const isVisible = ({ x }: { x: number }) =>
        x > left - 2 && x < left + visibleWay + 2;
      const now = Math.ceil(step);
      const food = yard.food.filter(isVisible);
      for (const meal of yard.findRest(food, pawns, now)) {
        drawCheese(paper, sheet, meal);
      }
      const rubbish = yard.rubbish.filter(isVisible);
      const things = [
        ...yard.findRest(rubbish, pawns, now).map((thing) => ({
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
  { toX, toY }: Projection,
  left: number,
  halfDepth: number,
): void {
  const [top, bottom] = [toY(-halfDepth), toY(halfDepth)];
  paper.fillStyle = "#4b6f72";
  paper.fillRect(0, 0, width, toY(halfDepth + 0.7));
  paper.fillStyle = "#7a3f38";
  paper.fillRect(0, 0, width, toY(-halfDepth - 0.6));
  paper.strokeStyle = "#2c484d";
  paper.lineWidth = 3;
  // Without any lines, nobody would see how fast it goes.
  for (let x = Math.ceil(left / 2) * 2; x < left + visibleWay; x += 2) {
    drawLine(paper, toX(x), top, toX(x - 0.3), bottom);
  }
  for (const [place, color] of [
    [1, flatBone],
    [ratRace.length, flatAcid],
  ] as const) {
    paper.strokeStyle = color;
    paper.lineWidth = 14;
    drawLine(paper, toX(place), top, toX(place), bottom);
  }
}

/** A wedge with holes, on a plate. */
function drawCheese(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  { x, z }: Food,
): void {
  const [left, top] = [toX(x), toY(z)];
  const size = 0.55 * pixelsPerMeter;
  paper.lineWidth = 4;
  paper.strokeStyle = flatInk;
  paper.fillStyle = flatBone;
  paper.beginPath();
  paper.ellipse(left, top, 1.2 * size, 0.9 * size, 0, 0, 2 * Math.PI);
  paper.fill();
  paper.stroke();
  paper.fillStyle = "#ef7d1a";
  paper.beginPath();
  paper.moveTo(left - 0.8 * size, top - 0.5 * size);
  paper.lineTo(left + 0.9 * size, top);
  paper.lineTo(left - 0.8 * size, top + 0.5 * size);
  paper.closePath();
  paper.fill();
  paper.stroke();
}

const colors: Record<Rubbish["kind"], readonly [string, string]> = {
  BIN: ["#2f7f55", "#235f41"],
  // Everything that a rat gets over is yellow.
  SACK: [flatAcid, "#c9a512"],
  FENCE: [flatAcid, "#93612c"],
};

function drawRubbish(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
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
  const { boost } = readRat(pawn);
  paper.save();
  paper.translate(sheet.toX(pawn.x), sheet.toY(pawn.z, pawn.y));
  paper.rotate(Math.atan2(pawn.facingZ * depthScale, pawn.facingX));
  paper.beginPath();
  const long = 0.85 * pixelsPerMeter;
  paper.ellipse(0, 0, long, 0.45 * pixelsPerMeter, 0, 0, 2 * Math.PI);
  paper.fillStyle = pawn.staggerSteps > 0 ? "#b0402a" : "#8a7566";
  paper.fill();
  paper.lineWidth = 4;
  paper.strokeStyle = boost > 0 ? "#a9c83c" : flatInk;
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
