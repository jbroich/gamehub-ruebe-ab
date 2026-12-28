import {
  type Barrel,
  type Chaser,
  getaway,
  type Road,
} from "../../../shared/minigames/getaway.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 52;
/** What lies in front of the vans, and behind them. */
const top = -4.5;
const visibleWay = 16;
const margin = 5;

const height = visibleWay * pixelsPerMeter;
const paints = ["#e6d3a0", "#3b3a5c"] as const;

/** Fluchtwagen seen from right above. The way leads to the top. */
export function createFlatGetaway(road: Road): FlatPicture {
  const { halfWidth } = road;
  const width = 2 * (halfWidth + margin) * pixelsPerMeter;
  const sheet: Projection = {
    pixelsPerMeter,
    toX: (x) => (x + halfWidth + margin) * pixelsPerMeter,
    toY: (z) => (z - top) * pixelsPerMeter,
  };
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, step } = moment;
      drawRoad(paper, sheet, halfWidth, step);
      for (const chaser of road.readChasers(pawns, step)) {
        drawChaser(paper, sheet, chaser, step);
      }
      for (const barrel of road.readBarrels(pawns, step)) {
        drawBarrel(paper, sheet, barrel);
      }
      paints.forEach((color, team) => {
        const van = road.vanOf(pawns, team);
        if (van) drawVan(paper, sheet, van, color);
      });
      for (const position of pawns.keys()) {
        drawFlatPawn(paper, sheet, moment, position, 0);
      }
    },
  };
}

function drawRoad(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  halfWidth: number,
  step: number,
): void {
  paper.fillStyle = "#6f8a86";
  paper.fillRect(0, 0, 2 * (halfWidth + margin) * pixelsPerMeter, height);
  paper.fillStyle = "#40505a";
  paper.fillRect(toX(-halfWidth), 0, 2 * halfWidth * pixelsPerMeter, height);
  paper.strokeStyle = flatBone;
  paper.lineWidth = 7;
  const way = (Math.max(0, step) * getaway.roadSpeed) / stepsPerSecond;
  for (let z = top - 6 + (way % 6); z < top + visibleWay; z += 6) {
    drawLine(paper, toX(0), toY(z), toX(0), toY(z + 3));
  }
}

function drawChaser(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  { x, z, kind, hits, isWarning }: Chaser,
  step: number,
): void {
  const wide = 2 * getaway.chaser.halfWidth[kind] * pixelsPerMeter;
  const long = 2 * getaway.chaser.halfLength[kind] * pixelsPerMeter;
  const isLit = isWarning && Math.floor(step / 3) % 2 === 0;
  paper.save();
  paper.translate(toX(x), toY(z));
  paper.fillStyle = isLit ? "#ff4a2a" : "#dfe6dc";
  paper.strokeStyle = flatInk;
  paper.lineWidth = 6;
  paper.fillRect(-wide / 2, -long / 2, wide, long);
  paper.strokeRect(-wide / 2, -long / 2, wide, long);
  paper.fillStyle = "#2f8f6a";
  paper.fillRect(-wide / 2, -long * 0.12, wide, long * 0.24);
  // What it is worth, as dots, and how many barrels it still takes.
  const left = getaway.chaser.strength[kind] - hits;
  paper.fillStyle = flatAcid;
  for (let dot = 0; dot < left; dot++) {
    paper.beginPath();
    paper.arc((dot - (left - 1) / 2) * 26, 0, 10, 0, 2 * Math.PI);
    paper.fill();
  }
  paper.restore();
}

function drawBarrel(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  { x, z }: Barrel,
): void {
  const size = getaway.barrel.radius * pixelsPerMeter;
  paper.fillStyle = "#2f94a8";
  paper.strokeStyle = flatInk;
  paper.lineWidth = 5;
  paper.beginPath();
  paper.arc(toX(x), toY(z), size, 0, 2 * Math.PI);
  paper.fill();
  paper.stroke();
}

function drawVan(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  { x, z, facingX, facingZ, staggerSteps }: Pawn,
  color: string,
): void {
  const { halfWidth, halfLength } = getaway.van;
  const [wide, long] = [2 * halfWidth, 2 * halfLength].map(
    (size) => size * pixelsPerMeter,
  ) as [number, number];
  paper.save();
  paper.translate(toX(x), toY(z));
  paper.rotate(Math.atan2(facingX, -facingZ));
  paper.fillStyle = color;
  paper.lineWidth = 6;
  paper.strokeStyle = staggerSteps > 0 ? flatAcid : flatInk;
  paper.fillRect(-wide / 2, -long / 2, wide, long);
  paper.strokeRect(-wide / 2, -long / 2, wide, long);
  paper.restore();
}
