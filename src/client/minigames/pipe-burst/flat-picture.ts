import {
  arena,
  directionOf,
  dockOf,
  findSpout,
  isRunningOut,
  joints,
  pipeBurst,
  readNetwork,
} from "../../../shared/minigames/pipe-burst.ts";
import {
  drawFlatPawn,
  drawLine,
  flatBone,
  flatInk,
  type FlatMoment,
  type FlatPicture,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import type { WaterPlan } from "./pipe-burst.ts";

const pixelsPerMeter = 62;
const tankWidth = 92;
const top = 128;
const width = Math.round(
  2 * (arena.halfWidth * pixelsPerMeter + tankWidth + 24),
);
const height = Math.round(top + 2 * arena.halfDepth * pixelsPerMeter + 24);
const water = "#36b3d4";

const projection: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (z, above = 0) =>
    top + (z - arena.center.z + arena.halfDepth - above * 0.5) * pixelsPerMeter,
};
const { toX, toY } = projection;

/** Rohrbruch from above. */
export function createFlatPipeBurst(plan: WaterPlan): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, step } = moment;
      const { swings, waters, tanks } = readNetwork(pawns);
      paper.fillStyle = "#3b4a4a";
      paper.fillRect(0, 0, width, height);
      paper.fillStyle = "#5c6e6a";
      const { halfWidth, halfDepth, center } = arena;
      paper.fillRect(
        toX(-halfWidth),
        toY(center.z - halfDepth),
        2 * halfWidth * pixelsPerMeter,
        2 * halfDepth * pixelsPerMeter,
      );
      drawTank(paper, 20, tanks[0], flatBone);
      drawTank(paper, width - 20 - tankWidth, tanks[1], flatInk);
      joints.forEach((_, pipe) => {
        drawPipe(paper, pipe, swings[pipe] ?? 0, waters[pipe] ?? 0, step);
      });
      const { place, pipe, next } = findSpout(plan.details, step);
      if (next !== undefined) pointTo(paper, toX((next - 1) * spacing));
      const x = toX((place - 1) * spacing);
      paper.fillStyle = pipe === undefined ? "#c8702e" : water;
      paper.beginPath();
      paper.moveTo(x - 26, toY(-3.3) - 40);
      paper.lineTo(x + 26, toY(-3.3) - 40);
      paper.lineTo(x, toY(-2.4) - 20);
      paper.closePath();
      paper.fill();
      paper.strokeStyle = flatInk;
      paper.lineWidth = 5;
      paper.stroke();
      const positions = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of positions) {
        drawFlatPawn(paper, projection, moment, position, 0);
        markTeam(paper, moment, position);
      }
    },
  };
}

const spacing = (joints[2]?.x ?? 0) - (joints[1]?.x ?? 0);

/** Where the water goes next. */
function pointTo(paper: CanvasRenderingContext2D, x: number): void {
  const y = toY(arena.center.z - arena.halfDepth) + 14;
  paper.beginPath();
  paper.moveTo(x - 17, y - 26);
  paper.lineTo(x + 17, y - 26);
  paper.lineTo(x, y);
  paper.closePath();
  paper.fillStyle = "#f4d01c";
  paper.fill();
  paper.strokeStyle = flatInk;
  paper.lineWidth = 4;
  paper.stroke();
}

function drawTank(
  paper: CanvasRenderingContext2D,
  x: number,
  level: number,
  frame: string,
): void {
  const [y, high] = [top, height - top - 40];
  paper.fillStyle = "#22303a";
  paper.fillRect(x, y, tankWidth, high);
  const filled = (level / 100) * high;
  paper.fillStyle = water;
  paper.fillRect(x, y + high - filled, tankWidth, filled);
  paper.strokeStyle = frame;
  paper.lineWidth = 9;
  paper.strokeRect(x, y, tankWidth, high);
  writeFlat(paper, String(Math.round(level)), {
    x: x + tankWidth / 2,
    y: y + high / 2,
    size: 44,
    color: flatBone,
  });
}

function drawPipe(
  paper: CanvasRenderingContext2D,
  pipe: number,
  swing: number,
  level: number,
  step: number,
): void {
  const joint = joints[pipe];
  if (!joint) return;
  for (const side of [-1, 1]) {
    const end = directionOf(side);
    const x = toX(joint.x + end.x * pipeBurst.pipeLength);
    const y = toY(joint.z + end.z * pipeBurst.pipeLength) + 14;
    paper.fillStyle = side < 0 ? flatBone : flatInk;
    paper.beginPath();
    paper.arc(x, y, 27, 0, 2 * Math.PI);
    paper.fill();
    paper.fillStyle = side < 0 ? flatInk : flatBone;
    paper.beginPath();
    paper.moveTo(x + side * 17, y);
    paper.lineTo(x - side * 9, y - 14);
    paper.lineTo(x - side * 9, y + 14);
    paper.fill();
  }
  const direction = directionOf(swing);
  const at = (distance: number) => ({
    x: toX(joint.x + direction.x * distance),
    y: toY(joint.z + direction.z * distance),
  });
  const [from, to] = [at(0), at(pipeBurst.pipeLength)];
  paper.lineCap = "round";
  for (const [thickness, color] of [
    [44, flatInk],
    [34, "#c8702e"],
    [20, "#3a2a26"],
  ] as const) {
    paper.lineWidth = thickness;
    paper.strokeStyle = color;
    drawLine(paper, from.x, from.y, to.x, to.y);
  }
  const front = Math.min(1, 2 * level) * pipeBurst.pipeLength;
  if (level > 0) {
    const end = at(front);
    paper.lineWidth = 20;
    paper.strokeStyle = water;
    drawLine(paper, from.x, from.y, end.x, end.y);
    // Moving strokes show where it runs, without any color.
    paper.strokeStyle = "#ffffff";
    paper.lineWidth = 6;
    paper.setLineDash([10, 26]);
    paper.lineDashOffset = -step * 5;
    drawLine(paper, from.x, from.y, end.x, end.y);
    paper.setLineDash([]);
  }
  if (!isRunningOut(level) || dockOf(swing) !== 0) return;
  const { reach } = pipeBurst.jet;
  for (let drop = 0; drop < 12; drop++) {
    const share = ((step * 0.09 + drop / 12) % 1) * reach;
    const spread = ((drop % 5) - 2) * 0.18 * share;
    const { x, y } = at(pipeBurst.pipeLength + share);
    paper.beginPath();
    const side = spread * pixelsPerMeter * 0.6;
    paper.arc(x + side * direction.z, y - side * direction.x, 9, 0, 7);
    paper.fillStyle = drop % 3 ? water : "#ffffff";
    paper.fill();
  }
}

/** Light or dark, like the tank it belongs to. */
function markTeam(
  paper: CanvasRenderingContext2D,
  { pawns }: FlatMoment,
  position: number,
): void {
  const pawn = pawns[position];
  if (!pawn) return;
  paper.beginPath();
  paper.arc(toX(pawn.x), toY(pawn.z, pawn.y), 11, 0, 2 * Math.PI);
  paper.fillStyle = position < pawns.length / 2 ? flatBone : flatInk;
  paper.fill();
  paper.strokeStyle = position < pawns.length / 2 ? flatInk : flatBone;
  paper.lineWidth = 4;
  paper.stroke();
}
