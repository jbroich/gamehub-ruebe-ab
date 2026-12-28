import {
  type Board,
  cleaver,
  isSliced,
  readAnnouncement,
  readState,
} from "../../../shared/minigames/cleaver.ts";
import type { Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";

const width = 1120;
const height = 620;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.86;
const heightScale = 0.42;
const { blade } = cleaver;

type Canvas = CanvasRenderingContext2D;

/** Hackbeil seen from above. */
export function createFlatCleaver(board: Board): FlatPicture {
  const pixelsPerMeter = width / (2 * board.plan.halfWidth + 2);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.58 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const { toX, toY } = paper;
  return {
    width,
    height,
    draw(canvas, moment) {
      const { pawns } = moment;
      drawBoard(canvas, paper, board);
      for (const leader of pawns.slice(0, board.leaderCount)) {
        drawTarget(canvas, paper, leader);
      }
      const runners = [...pawns.keys()]
        .slice(board.leaderCount)
        .toSorted(
          (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
        );
      for (const position of runners) {
        const pawn = pawns[position];
        if (!pawn) continue;
        if (isSliced(pawn)) drawSlices(canvas, paper, pawn);
        else {
          drawFlatPawn(canvas, paper, moment, position, 0);
          if (pawn.loot) drawFlag(canvas, toX(pawn.x) + 24, toY(pawn.z, 1.4));
        }
      }
      pawns.slice(0, board.leaderCount).forEach((leader, position) => {
        drawBlade(canvas, paper, leader);
        // The figure sits on top of its cleaver.
        const raised = pawns.map((pawn, index) =>
          index === position ? { ...pawn, y: pawn.y + 1.2 } : pawn,
        );
        const shown = { ...moment, pawns: raised };
        drawFlatPawn(canvas, paper, shown, position, leader.y + 1.2);
      });
    },
  };
}

function drawBoard(
  canvas: Canvas,
  { toX, toY }: Projection,
  { details, goal, plan }: Board,
): void {
  const { halfWidth, halfDepth, homeX, flagX } = plan;
  canvas.fillStyle = "#5f8088";
  canvas.fillRect(0, 0, width, height);
  const [left, top] = [toX(-halfWidth), toY(-halfDepth)];
  const [wide, deep] = [toX(halfWidth) - left, toY(halfDepth) - top];
  canvas.fillStyle = "#d4a057";
  canvas.fillRect(left, top, wide, deep);
  canvas.strokeStyle = "#b97f3c";
  canvas.lineWidth = 4;
  for (let line = 1; line < 6; line++) {
    const y = top + (line * deep) / 6;
    drawLine(canvas, left, y, left + wide, y);
  }
  canvas.fillStyle = "#e9b9a5";
  canvas.fillRect(left, top, toX(homeX) - left, deep);
  canvas.fillStyle = "#f4c22a";
  canvas.fillRect(toX(flagX), top, left + wide - toX(flagX), deep);
  canvas.strokeStyle = ink;
  canvas.lineWidth = 6;
  canvas.strokeRect(left, top, wide, deep);
  for (const { x, z } of details.notches) {
    canvas.lineWidth = 14;
    canvas.strokeStyle = "#4a2c14";
    const reach = blade.halfDepth * 0.9;
    drawLine(canvas, toX(x), toY(z - reach), toX(x), toY(z + reach));
  }
  for (let flag = 0; flag < details.flags; flag++) {
    const share = goal > 1 ? flag / (goal - 1) : 0;
    drawFlag(canvas, left + 18, top + 30 + share * (deep - 40));
  }
  drawFlag(canvas, toX(flagX) + 50, toY(0));
}

function drawFlag(canvas: Canvas, x: number, y: number): void {
  canvas.strokeStyle = ink;
  canvas.lineWidth = 4;
  drawLine(canvas, x, y, x, y - 32);
  canvas.fillStyle = "#e5341c";
  canvas.fillRect(x, y - 32, 22, 15);
  canvas.strokeRect(x, y - 32, 22, 15);
}

function drawTarget(
  canvas: Canvas,
  { toX, toY, pixelsPerMeter }: Projection,
  leader: Pawn,
): void {
  const state = readState(leader);
  const isComing = state === "ANNOUNCED" || state === "FALLING";
  const size = isComing ? 0.55 + 0.45 * readAnnouncement(leader) : 1;
  const [wide, deep] = [
    2 * blade.halfWidth * pixelsPerMeter * size,
    2 * blade.halfDepth * depthScale * pixelsPerMeter * size,
  ];
  const [x, y] = [toX(leader.x), toY(leader.z)];
  if (isComing) {
    canvas.fillStyle = "#e5341cbb";
    canvas.fillRect(x - wide / 2, y - deep / 2, wide, deep);
  }
  canvas.lineWidth = 6;
  canvas.strokeStyle = bone;
  canvas.strokeRect(x - wide / 2, y - deep / 2, wide, deep);
}

function drawBlade(
  canvas: Canvas,
  { toX, toY, pixelsPerMeter }: Projection,
  { x, y, z }: Pawn,
): void {
  const [middle, bottom] = [toX(x), toY(z + blade.halfDepth * 0.6, y)];
  const tall = 2 * blade.halfDepth * pixelsPerMeter * 0.7;
  canvas.fillStyle = "#aebfc4";
  canvas.strokeStyle = ink;
  canvas.lineWidth = 5;
  const half = blade.halfWidth * pixelsPerMeter;
  canvas.fillRect(middle - half, bottom - tall, 2 * half, tall);
  canvas.strokeRect(middle - half, bottom - tall, 2 * half, tall);
}

function drawSlices(
  canvas: Canvas,
  { toX, toY }: Projection,
  { x, z }: Pawn,
): void {
  for (let slice = 0; slice < 4; slice++) {
    canvas.beginPath();
    const across = toX(x) + (slice - 1.5) * 26;
    canvas.ellipse(across, toY(z), 11, 24, 0.2, 0, 2 * Math.PI);
    canvas.fillStyle = bone;
    canvas.fill();
    canvas.lineWidth = 4;
    canvas.strokeStyle = ink;
    canvas.stroke();
  }
  writeFlat(canvas, "zack", {
    x: toX(x),
    y: toY(z) - 38,
    size: 30,
    color: acid,
  });
}
