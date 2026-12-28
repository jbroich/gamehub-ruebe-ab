import {
  cranePull as rules,
  type CranePullDetails,
  findHeights,
} from "../../../shared/minigames/crane-pull.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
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
import { findHammer, type Hammer } from "./hammer.ts";

const width = 1040;
const height = 620;
const pixelsPerMeter = 74;
const groundY = 540;
const beamY = 60;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (z, up = 0) => groundY + (z - rules.z - up) * pixelsPerMeter,
};

/** Kranziehen from the front, because everything in it goes up and down. */
export function createFlatCrane(
  readDetails: () => CranePullDetails,
): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { beats, verdicts } = readDetails();
      const { seenStep, pawns } = moment;
      canvas.fillStyle = "#d9702a";
      canvas.fillRect(0, 0, width, height);
      canvas.fillStyle = "#41677a";
      canvas.fillRect(0, groundY - 30, width, height);
      canvas.fillStyle = acid;
      canvas.fillRect(20, beamY - 26, width - 40, 26);
      findHeights(verdicts, seenStep).forEach((crate, team) =>
        drawCrate(canvas, team === 0 ? -1 : 1, crate),
      );
      drawHammer(canvas, findHammer(beats, seenStep));
      pawns.forEach((pawn, position) => {
        const x = paper.toX(pawn.x);
        canvas.strokeStyle = "#d9b36c";
        canvas.lineWidth = 9;
        drawLine(canvas, x, beamY, x, groundY);
        const isPulling = pawn.shoveCoolDownSteps > 1;
        const shown = pawns.map((one, at) =>
          at === position
            ? { ...one, shoveCoolDownSteps: 0, y: isPulling ? 0 : 0.35 }
            : one,
        );
        const view = { ...moment, pawns: shown };
        drawFlatPawn(canvas, paper, view, position, 0);
      });
    },
  };
}

function drawCrate(
  canvas: CanvasRenderingContext2D,
  side: -1 | 1,
  crate: number,
): void {
  const x = paper.toX(side * 1.55);
  const share = (crate - rules.start) / (rules.top - rules.start);
  const size = 82;
  const y = groundY - 30 - size - share * (groundY - beamY - 160);
  canvas.strokeStyle = ink;
  canvas.lineWidth = 7;
  drawLine(canvas, x, beamY, x, y);
  canvas.fillStyle = side < 0 ? "#e2b06c" : "#7d5226";
  canvas.fillRect(x - size / 2, y, size, size);
  canvas.strokeRect(x - size / 2, y, size, size);
  drawLine(canvas, x - size / 2, y, x + size / 2, y + size);
}

function drawHammer(
  canvas: CanvasRenderingContext2D,
  { height: lift, isStuck, sinceBlow }: Hammer,
): void {
  const x = width / 2;
  const bottom = groundY - 60;
  const y = bottom - 96 - lift * 260;
  const isLoud = sinceBlow < 0.2 * stepsPerSecond;
  canvas.fillStyle = ink;
  canvas.fillRect(x - 60, beamY, 12, bottom - beamY);
  canvas.fillRect(x + 48, beamY, 12, bottom - beamY);
  canvas.fillStyle = isLoud ? acid : "#8fa3a8";
  canvas.fillRect(x - 64, bottom, 128, 34);
  canvas.fillStyle = isStuck ? "#e5341c" : bone;
  canvas.fillRect(x - 44, y, 88, 96);
  canvas.lineWidth = 6;
  canvas.strokeStyle = ink;
  canvas.strokeRect(x - 44, y, 88, 96);
  writeFlat(canvas, isStuck ? "X" : "▼", {
    x,
    y: y + 70,
    size: 60,
    color: isStuck ? bone : acid,
  });
  if (isLoud) {
    writeFlat(canvas, "RUMS", { x, y: bottom - 6, size: 54, color: acid });
  }
}
