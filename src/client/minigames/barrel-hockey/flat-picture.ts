import {
  axleOf,
  type Barrel,
  barrelHockey,
  readBarrels,
  type Rink,
} from "../../../shared/minigames/barrel-hockey.ts";
import { bodyRadius } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatInk as ink,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";

const width = 1120;
const height = 560;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.9;
const heightScale = 0.55;
const { goalDepth, barrel: kind } = barrelHockey;
/** Light on the left, dark on the right, like the scarves. */
const colors = [
  { main: "#efe4c8", stripe: "#2c93b8" },
  { main: "#2a1c30", stripe: "#e5341c" },
] as const;

type Paper = CanvasRenderingContext2D;

/** Fasshockey seen from above. */
export function createFlatBarrelHockey(rink: Rink): FlatPicture {
  const { halfWidth, halfDepth, goalHalfWidth } = rink;
  const pixelsPerMeter = width / (2 * (halfWidth + goalDepth) + 0.6);
  const projection: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.54 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const { toX, toY } = projection;

  function drawIce(paper: Paper): void {
    paper.fillStyle = "#2b5468";
    paper.fillRect(0, 0, width, height);
    const top = toY(-halfDepth);
    const goalTop = toY(-goalHalfWidth);
    const goalSize = toY(goalHalfWidth) - goalTop;
    for (const [team, { main, stripe }] of colors.entries()) {
      const side = team === 0 ? -1 : 1;
      const from = toX(side < 0 ? -halfWidth - goalDepth : halfWidth);
      paper.fillStyle = stripe;
      paper.fillRect(from, goalTop, goalDepth * pixelsPerMeter, goalSize);
      paper.lineWidth = 12;
      paper.strokeStyle = main;
      paper.strokeRect(from, goalTop, goalDepth * pixelsPerMeter, goalSize);
    }
    const size = toY(halfDepth) - top;
    const half = halfWidth * pixelsPerMeter;
    paper.fillStyle = "#a5d6e6";
    paper.fillRect(toX(-halfWidth), top, half, size);
    paper.fillStyle = "#dfb9bb";
    paper.fillRect(toX(0), top, half, size);
    paper.strokeStyle = "#c9402a";
    paper.lineWidth = 6;
    drawLine(paper, toX(0), top, toX(0), top + size);
    paper.lineWidth = 10;
    for (const [team, { stripe }] of colors.entries()) {
      const x = team === 0 ? -halfWidth : halfWidth;
      paper.strokeStyle = stripe;
      for (const y of [top, top + size]) {
        drawLine(paper, toX(x), y, toX(0), y);
      }
      drawLine(paper, toX(x), top, toX(x), goalTop);
      drawLine(paper, toX(x), goalTop + goalSize, toX(x), top + size);
    }
  }

  function drawBarrel(paper: Paper, barrel: Barrel): void {
    const { x, y, z, rolled } = barrel;
    const axle = axleOf(barrel);
    const length = (kind.halfLength + kind.radius) * 0.9 * pixelsPerMeter;
    const thickness = kind.radius * pixelsPerMeter;
    const angle = Math.atan2(axle.z * depthScale, axle.x);
    paper.fillStyle = "#0006";
    paper.beginPath();
    paper.ellipse(toX(x), toY(z), length, thickness, angle, 0, 2 * Math.PI);
    paper.fill();
    if (y > barrelHockey.dropHeight - 1) return;
    paper.save();
    paper.translate(toX(x), toY(z, y));
    paper.rotate(angle);
    paper.fillStyle = "#c98a45";
    paper.fillRect(-length, -thickness, 2 * length, 2 * thickness);
    paper.fillStyle = "#e5341c";
    // One stripe that comes around again and again shows how it rolls.
    const turn = Math.sin(rolled / kind.radius);
    if (Math.cos(rolled / kind.radius) > 0) {
      paper.fillRect(
        -length * 0.8,
        turn * thickness * 0.8 - 5,
        1.6 * length,
        10,
      );
    }
    paper.strokeStyle = ink;
    paper.lineWidth = 5;
    paper.strokeRect(-length, -thickness, 2 * length, 2 * thickness);
    for (const at of [-0.55, 0.55]) {
      drawLine(paper, at * length, -thickness, at * length, thickness);
    }
    paper.restore();
  }

  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns } = moment;
      drawIce(paper);
      for (const barrel of readBarrels(pawns)) drawBarrel(paper, barrel);
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        const pawn = pawns[position];
        if (!pawn) continue;
        drawFlatPawn(paper, projection, moment, position, 0);
        const { main, stripe } = colors[rink.teamOf(position)];
        const radius = bodyRadius * pixelsPerMeter;
        const [x, y] = [toX(pawn.x), toY(pawn.z, pawn.y)];
        for (const [size, color] of [
          [9, main],
          [4, stripe],
        ] as const) {
          paper.lineWidth = size;
          paper.strokeStyle = color;
          paper.beginPath();
          paper.arc(x, y, radius * 0.72, 0.15 * Math.PI, 0.85 * Math.PI);
          paper.stroke();
        }
      }
    },
  };
}
