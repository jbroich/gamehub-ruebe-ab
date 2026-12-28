import {
  potatoCannon as rules,
  type Yard,
} from "../../../shared/minigames/potato-cannon.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatMoment,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import { findAimLength, findFuse, showYard } from "./shown-yard.ts";

const pixelsPerMeter = 70;
const margin = 0.7;
const width = (rules.pivotX + 2.2 - rules.left) * pixelsPerMeter;
const height = 2 * (rules.halfDepth + margin) * pixelsPerMeter;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => (x - rules.left) * pixelsPerMeter,
  toY: (z, up = 0) => height / 2 + (z - 0.6 * up) * pixelsPerMeter,
};

/** Kartoffelkanone from above, with the wall on the right. */
export function createFlatPotatoCannon(yard: Yard): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { own, pawns, seenStep } = moment;
      const shown = showYard(yard, moment, own);
      drawYard(canvas);
      pawns.forEach((pawn, position) => {
        if (!yard.isGunner(position)) return;
        const length = findAimLength(yard, pawn, position, shown.crates);
        const pivot = yard.pivotOf(position);
        canvas.lineWidth = 6;
        canvas.strokeStyle = findFuse(yard, pawn) === undefined ? bone : acid;
        canvas.setLineDash([14, 12]);
        drawLine(
          canvas,
          paper.toX(pivot.x),
          paper.toY(pivot.z),
          paper.toX(pivot.x + pawn.facingX * length),
          paper.toY(pivot.z + pawn.facingZ * length),
        );
        canvas.setLineDash([]);
      });
      drawWall(canvas, yard, seenStep);
      yard.covers.forEach(({ x, z }, index) =>
        drawCover(canvas, x, z, shown.crates[index] ?? 0),
      );
      for (const { x, z, age } of shown.impacts) {
        if (age < 20) fillCircle(canvas, x, z, 0.3 + age * 0.05, "#f3e2a0");
      }
      for (const position of pawns.keys()) {
        if (yard.isGunner(position)) drawCannon(canvas, yard, moment, position);
        const ground = yard.isGunner(position) ? rules.wallHeight : 0;
        drawFlatPawn(canvas, paper, moment, position, ground);
      }
      for (const { x, y, z } of shown.potatoes) {
        fillCircle(canvas, x, z, rules.potato.radius, "#0006");
        const radius = rules.potato.radius;
        fillCircle(canvas, x, z - 0.6 * y, radius, "#c9984a");
        canvas.stroke();
      }
    },
  };
}

function drawYard(canvas: CanvasRenderingContext2D): void {
  canvas.fillStyle = "#41677a";
  canvas.fillRect(0, 0, width, height);
  canvas.strokeStyle = "#7fa3a8";
  canvas.lineWidth = 4;
  canvas.setLineDash([10, 14]);
  for (const column of [rules.startX, ...rules.columns]) {
    const x = paper.toX(column);
    drawLine(canvas, x, 0, x, height);
  }
  canvas.setLineDash([]);
}

function drawWall(
  canvas: CanvasRenderingContext2D,
  yard: Yard,
  step: number,
): void {
  const left = paper.toX(rules.wallX);
  canvas.fillStyle = "#8c4a35";
  canvas.fillRect(left, 0, width - left, height);
  const stoneHeight = height / rules.stones;
  const knocked = yard.knocksUntil(step).length;
  canvas.lineWidth = 4;
  canvas.strokeStyle = ink;
  for (let stone = 0; stone < rules.stones; stone++) {
    canvas.fillStyle = stone < knocked ? ink : "#c9b48a";
    canvas.fillRect(left, stone * stoneHeight, 26, stoneHeight);
    canvas.strokeRect(left, stone * stoneHeight, 26, stoneHeight);
  }
}

function drawCover(
  canvas: CanvasRenderingContext2D,
  x: number,
  z: number,
  crates: number,
): void {
  if (crates === 0) return;
  const { halfWidth, halfDepth } = rules.cover;
  const left = paper.toX(x - halfWidth);
  const top = paper.toY(z - halfDepth);
  canvas.fillStyle = crates === 2 ? "#cf9450" : "#8a5f30";
  canvas.lineWidth = 5;
  canvas.strokeStyle = ink;
  const size = [
    2 * halfWidth * pixelsPerMeter,
    2 * halfDepth * pixelsPerMeter,
  ] as const;
  canvas.fillRect(left, top, ...size);
  canvas.strokeRect(left, top, ...size);
  if (crates === 2)
    canvas.strokeRect(left + 9, top + 9, size[0] - 18, size[1] - 18);
}

function drawCannon(
  canvas: CanvasRenderingContext2D,
  yard: Yard,
  { pawns }: FlatMoment,
  position: number,
): void {
  const pawn = pawns[position];
  if (!pawn) return;
  const { x, z } = yard.pivotOf(position);
  const { barrelLength, wallHeight } = rules;
  for (const [thickness, color] of [
    [44, ink],
    [34, "#c9772c"],
  ] as const) {
    canvas.lineWidth = thickness;
    canvas.strokeStyle = color;
    drawLine(
      canvas,
      paper.toX(x),
      paper.toY(z, wallHeight),
      paper.toX(x + pawn.facingX * barrelLength),
      paper.toY(z + pawn.facingZ * barrelLength, wallHeight),
    );
  }
  if (findFuse(yard, pawn) === undefined) return;
  const place = { x: paper.toX(x), y: paper.toY(z, 2.6), size: 34 };
  writeFlat(canvas, "ZISCH", { ...place, color: acid });
}

function fillCircle(
  canvas: CanvasRenderingContext2D,
  x: number,
  z: number,
  radius: number,
  color: string,
): void {
  canvas.beginPath();
  canvas.arc(
    paper.toX(x),
    paper.toY(z),
    radius * pixelsPerMeter,
    0,
    2 * Math.PI,
  );
  canvas.fillStyle = color;
  canvas.fill();
  canvas.lineWidth = 4;
  canvas.strokeStyle = ink;
}
