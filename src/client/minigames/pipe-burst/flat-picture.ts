import {
  countWater,
  directionOf,
  findCellar,
  findTurn,
  pipeBurst,
  readSwing,
} from "../../../shared/minigames/pipe-burst.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";
import type { WaterPlan } from "./pipe-burst.ts";

const [width, height] = [1380, 720];
const water = "#36b3d4";

/** Rohrbruch from above. */
export function createFlatPipeBurst(
  plan: WaterPlan,
  figureCount: number,
): FlatPicture {
  const { arena, joint, pipeLength, jetReach, tank } = findCellar(figureCount);
  const pixelsPerMeter = 560 / (2 * arena.halfDepth);
  const projection: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, above = 0) =>
      130 +
      (z - arena.center.z + arena.halfDepth - above * 0.5) * pixelsPerMeter,
  };
  const { toX, toY } = projection;

  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, step } = moment;
      const swing = readSwing(pawns);
      const turn = findTurn(plan.details, step);
      paper.fillStyle = "#3b4a4a";
      paper.fillRect(0, 0, width, height);
      for (const side of [-1, 1] as const) {
        const halfWidth = arena.halfWidth * pixelsPerMeter;
        paper.fillStyle = side < 0 ? "#98a596" : "#647472";
        paper.fillRect(toX(0), 130, side * halfWidth, 560);
        drawArrow(paper, toX(side * 3.2), toY(joint.z - 1.5), side);
        const level = countWater(plan.details, side, step);
        drawTank(paper, side, level);
      }

      const direction = directionOf(swing);
      const at = (distance: number) => ({
        x: toX(joint.x + direction.x * distance),
        y: toY(joint.z + direction.z * distance),
      });
      const thickness = 2 * pipeBurst.pipeRadius * pixelsPerMeter;
      const [from, tip] = [at(0), at(pipeLength)];
      const isLoading = turn.state === "GUSHING";
      const goal = isLoading
        ? { x: toX(turn.side * tank.x), y: toY(tank.z) }
        : at(pipeLength + jetReach);
      paper.lineCap = "round";
      for (const [size, color] of [
        [thickness, water],
        [thickness * 0.35, "#ffffff"],
      ] as const) {
        paper.strokeStyle = color;
        paper.lineWidth = size;
        drawLine(paper, tip.x, tip.y, goal.x, goal.y);
      }
      if (isLoading && turn.age < 25) {
        // Bursts on the side of those who could not hold it.
        for (const share of [0.35, 0.6, 0.85]) {
          const crack = at(share * pipeLength);
          const reach =
            3.2 * pixelsPerMeter * Math.sin((turn.age / 25) * Math.PI);
          paper.strokeStyle = water;
          paper.lineWidth = thickness * 0.5;
          drawLine(
            paper,
            crack.x,
            crack.y,
            crack.x - turn.side * direction.z * reach,
            crack.y + turn.side * direction.x * reach,
          );
        }
      }
      for (const [size, color] of [
        [thickness + 10, flatInk],
        [thickness, "#c8702e"],
        [thickness * 0.45, water],
      ] as const) {
        paper.strokeStyle = color;
        paper.lineWidth = size;
        drawLine(paper, from.x, from.y, tip.x, tip.y);
      }
      // Moving strokes show where it runs, without any color.
      paper.strokeStyle = "#ffffff";
      paper.lineWidth = 8;
      paper.setLineDash([12, 40]);
      paper.lineDashOffset = -step * 8;
      drawLine(paper, from.x, from.y, tip.x, tip.y);
      paper.setLineDash([]);
      paper.beginPath();
      paper.arc(from.x, from.y, thickness * 0.75, 0, 2 * Math.PI);
      paper.fillStyle = flatAcid;
      paper.fill();
      paper.strokeStyle = flatInk;
      paper.lineWidth = 6;
      paper.stroke();
      const positions = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of positions) {
        drawFlatPawn(paper, projection, moment, position, 0);
      }
    },
  };

  /** The one on the right belongs to the first team, which is the light one. */
  function drawTank(
    paper: CanvasRenderingContext2D,
    side: -1 | 1,
    level: number,
  ): void {
    const wide = 2 * tank.radius * pixelsPerMeter;
    const x = toX(side * tank.x) - wide / 2;
    const [y, high] = [84, toY(tank.z + tank.radius) - 84];
    paper.fillStyle = "#22303a";
    paper.fillRect(x, y, wide, high);
    const { fullTank } = pipeBurst;
    const filled = (Math.min(fullTank, level) / fullTank) * high;
    paper.fillStyle = water;
    paper.fillRect(x, y + high - filled, wide, filled);
    paper.strokeStyle = side > 0 ? flatBone : flatInk;
    paper.lineWidth = 5;
    for (let mark = 1; mark < fullTank; mark++) {
      const markY = y + (high * mark) / fullTank;
      drawLine(paper, x, markY, x + wide, markY);
    }
    paper.lineWidth = 12;
    paper.strokeRect(x, y, wide, high);
  }
}

/** Points to the tank of whoever stands there. */
function drawArrow(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: -1 | 1,
): void {
  paper.beginPath();
  for (const [across, down] of [
    [90, 0],
    [25, 52],
    [25, 20],
    [-80, 20],
    [-80, -20],
    [25, -20],
    [25, -52],
  ] as const) {
    paper.lineTo(x - side * across, y + down);
  }
  paper.closePath();
  paper.fillStyle = side < 0 ? flatBone : flatInk;
  paper.fill();
  paper.strokeStyle = side < 0 ? flatInk : flatBone;
  paper.lineWidth = 6;
  paper.stroke();
}
