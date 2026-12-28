import {
  type Ballast,
  getaway,
  type Road,
  type Roadblock,
} from "../../../shared/minigames/getaway.ts";
import type { Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 40;
const visibleWay = 24;
/** So much of it lies behind the van that is behind. */
const behind = 4;
const margin = 5.5;

const width = 2 * (getaway.halfWidth + margin) * pixelsPerMeter;
const height = visibleWay * pixelsPerMeter;
const paints = ["#e6d3a0", "#3b3a5c"] as const;

/** Fluchtwagen seen from right above. The way leads to the top. */
export function createFlatGetaway(road: Road): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, step } = moment;
      const vans = road.details.crews.map(([driver = -1]) => pawns[driver]);
      const last = Math.max(...vans.map((van) => van?.z ?? 0));
      const top = last + behind - visibleWay;
      const sheet: Projection = {
        pixelsPerMeter,
        toX: (x) => (x + getaway.halfWidth + margin) * pixelsPerMeter,
        toY: (z) => (z - top) * pixelsPerMeter,
      };
      drawRoad(paper, sheet, top);
      const isVisible = ({ z }: { z: number }) =>
        z > top - 3 && z < top + visibleWay + 3;
      for (const block of road.readBlocks(pawns)) {
        if (isVisible(block)) drawBlock(paper, sheet, block);
      }
      for (const item of road.readBallast(pawns, step)) {
        if (isVisible(item)) drawBallast(paper, sheet, item);
      }
      vans.forEach((van, team) => {
        if (van) drawVan(paper, sheet, van, paints[team] ?? flatBone);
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
  top: number,
): void {
  const { halfWidth, length } = getaway;
  paper.fillStyle = "#6f8a86";
  paper.fillRect(0, 0, width, height);
  paper.fillStyle = "#40505a";
  const across = 2 * halfWidth * pixelsPerMeter;
  paper.fillRect(toX(-halfWidth), 0, across, height);
  paper.strokeStyle = flatBone;
  paper.lineWidth = 7;
  for (let z = Math.floor(top / 6) * 6; z < top + visibleWay; z += 6) {
    drawLine(paper, toX(0), toY(z), toX(0), toY(z + 3));
  }
  paper.strokeStyle = flatAcid;
  paper.lineWidth = 16;
  drawLine(paper, toX(-halfWidth), toY(-length), toX(halfWidth), toY(-length));
}

function drawBox(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  place: { x: number; z: number },
  halfWidth: number,
  halfDepth: number,
  color: string,
): void {
  paper.fillStyle = color;
  paper.strokeStyle = flatInk;
  paper.lineWidth = 5;
  const box = [
    toX(place.x - halfWidth),
    toY(place.z - halfDepth),
    2 * halfWidth * pixelsPerMeter,
    2 * halfDepth * pixelsPerMeter,
  ] as const;
  paper.fillRect(...box);
  paper.strokeRect(...box);
}

function drawBlock(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  block: Roadblock,
): void {
  const color = block.kind === "CAR" ? "#8c3a28" : flatAcid;
  drawBox(paper, sheet, block, block.halfWidth, block.halfDepth, color);
}

function drawBallast(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  item: Ballast,
): void {
  const { half } = getaway.ballast;
  const color = item.kind === "BARREL" ? "#2f94a8" : "#cf9450";
  drawBox(paper, sheet, item, half, half, color);
}

function drawVan(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  { x, z, facingX, facingZ, staggerSteps }: Pawn,
  color: string,
): void {
  paper.save();
  paper.translate(toX(x), toY(z));
  paper.rotate(Math.atan2(facingX, -facingZ));
  const [wide, long] = [1.8 * pixelsPerMeter, 3.8 * pixelsPerMeter];
  paper.fillStyle = color;
  paper.lineWidth = 6;
  paper.strokeStyle = staggerSteps > 0 ? flatAcid : flatInk;
  paper.fillRect(-wide / 2, -long / 2, wide, long);
  paper.strokeRect(-wide / 2, -long / 2, wide, long);
  paper.restore();
}
