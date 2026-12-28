import {
  blackIce as rules,
  findReach,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import { colorOf } from "../../characters.ts";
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
import { findLeaders, listShownBlocks } from "./shown-blocks.ts";

const pixelsPerMeter = 70;
/** From the middle to the edge of the paper, in meters. */
const reach = 5.2;
const size = 2 * reach * pixelsPerMeter;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => size / 2 + x * pixelsPerMeter,
  toY: (z, height = 0) => size / 2 + (z - 0.6 * height) * pixelsPerMeter,
};

/** Glatteis from above. */
export function createFlatBlackIce(rink: IceRink): FlatPicture {
  return {
    width: size,
    height: size,
    draw(canvas, moment) {
      drawPlate(canvas, rink);
      const { contenders, own, step, seenStep, pawns } = moment;
      const blocks = listShownBlocks(rink, moment, own);
      const leaders = findLeaders(rink, blocks, seenStep);
      for (const block of blocks) {
        const color = colorOf(contenders[block.owner]?.character ?? 0);
        const isLeading = block === leaders[0]?.block;
        const depth = Math.max(0, 1 + block.y);
        drawBlock(canvas, block.x, block.z, color, depth, isLeading);
      }
      pawns.forEach((pawn, position) => {
        const shown = position === own ? step : seenStep;
        if (!rink.hasBlock(position, shown)) return;
        const { x, z } = rink.preparePush(pawn, position, Math.floor(shown));
        const color = colorOf(contenders[position]?.character ?? 0);
        if (position === own) drawAim(canvas, moment, x, z);
        drawBlock(canvas, x, z, color, 1, false);
      });
      for (const { block, points } of leaders) {
        const place = { x: paper.toX(block.x), y: paper.toY(block.z) + 12 };
        writeFlat(canvas, String(points), { ...place, size: 36, color: bone });
      }
      for (const position of pawns.keys()) {
        drawFlatPawn(canvas, paper, moment, position, 0);
      }
    },
  };
}

function drawPlate(canvas: CanvasRenderingContext2D, rink: IceRink): void {
  canvas.fillStyle = "#2c5a6c";
  canvas.fillRect(0, 0, size, size);
  const { plateRadius } = rules;
  for (const [radius, color] of [
    [plateRadius + 0.7, "#12303f"],
    [plateRadius, "#86bccb"],
    [rink.firmRadius, "#d8f3f7"],
    [0.85, "#e5341c"],
    [0.62, "#d8f3f7"],
  ] as const) {
    canvas.beginPath();
    canvas.arc(size / 2, size / 2, radius * pixelsPerMeter, 0, 2 * Math.PI);
    canvas.fillStyle = color;
    canvas.fill();
    canvas.lineWidth = 3;
    canvas.strokeStyle = ink;
    canvas.stroke();
  }
  // The fish.
  canvas.fillStyle = "#27506a";
  canvas.beginPath();
  canvas.ellipse(size / 2, size / 2, 34, 15, 0, 0, 2 * Math.PI);
  canvas.moveTo(size / 2 + 28, size / 2);
  canvas.lineTo(size / 2 + 52, size / 2 - 16);
  canvas.lineTo(size / 2 + 52, size / 2 + 16);
  canvas.fill();
}

function drawBlock(
  canvas: CanvasRenderingContext2D,
  x: number,
  z: number,
  color: string,
  scale: number,
  isLeading: boolean,
): void {
  const radius = rules.block.radius * pixelsPerMeter * scale;
  if (radius <= 0) return;
  canvas.beginPath();
  for (let corner = 0; corner < 8; corner++) {
    const angle = ((corner + 0.5) / 4) * Math.PI;
    canvas.lineTo(
      paper.toX(x) + Math.cos(angle) * radius,
      paper.toY(z) + Math.sin(angle) * radius,
    );
  }
  canvas.closePath();
  canvas.fillStyle = "#a5dbe8";
  canvas.fill();
  canvas.lineWidth = isLeading ? 9 : 4;
  canvas.strokeStyle = isLeading ? acid : ink;
  canvas.stroke();
  canvas.beginPath();
  canvas.arc(paper.toX(x), paper.toY(z), radius * 0.58, 0, 2 * Math.PI);
  canvas.fillStyle = color;
  canvas.fill();
  canvas.lineWidth = 3;
  canvas.strokeStyle = ink;
  canvas.stroke();
}

function drawAim(
  canvas: CanvasRenderingContext2D,
  { pawns, own }: FlatMoment,
  x: number,
  z: number,
): void {
  const pawn = pawns[own];
  if (!pawn) return;
  const reach = findReach(pawn.windUpSteps ?? 0);
  const [toX, toZ] = [x + pawn.facingX * reach, z + pawn.facingZ * reach];
  canvas.setLineDash([16, 10]);
  for (const [width, color] of [
    [13, ink],
    [7, bone],
  ] as const) {
    canvas.lineWidth = width;
    canvas.strokeStyle = color;
    drawLine(
      canvas,
      paper.toX(x),
      paper.toY(z),
      paper.toX(toX),
      paper.toY(toZ),
    );
  }
  canvas.setLineDash([]);
  canvas.beginPath();
  const radius = rules.block.radius * pixelsPerMeter;
  canvas.arc(paper.toX(toX), paper.toY(toZ), radius, 0, 2 * Math.PI);
  canvas.lineWidth = 7;
  canvas.strokeStyle = bone;
  canvas.stroke();
}
