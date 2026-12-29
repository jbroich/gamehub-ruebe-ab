import {
  type Command,
  findSpot,
  isMistake,
  type KresseSaysDetails,
} from "../../../shared/minigames/kresse-says.ts";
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
import { fallSteps, findShow, signSteps } from "./show.ts";

const width = 960;
const height = 560;
const groundY = 385;
const signY = 175;

/** Which way an arrow points, as an angle on paper. */
const angles: Readonly<Record<Command, number>> = {
  RIGHT: 0,
  DUCK: Math.PI / 2,
  LEFT: Math.PI,
  JUMP: -Math.PI / 2,
};

/** Kresse sagt from the front: her sign, and below it whoever has to obey. */
export function createFlatKresseSays(
  readDetails: () => KresseSaysDetails,
): FlatPicture {
  const { figureCount } = readDetails();
  const pixelsPerMeter = Math.min(100, 860 / (figureCount * 1.42 + 0.6));
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) => groundY + (z - up) * pixelsPerMeter * 0.75,
  };
  return {
    width,
    height,
    draw(canvas, moment) {
      canvas.fillStyle = "#7d4232";
      canvas.fillRect(0, 0, width, 270);
      canvas.fillStyle = "#41677a";
      canvas.fillRect(0, 270, width, height);
      canvas.strokeStyle = ink;
      canvas.lineWidth = 7;
      drawLine(canvas, 0, 270, width, 270);
      const show = findShow(readDetails(), moment.seenStep);
      const isSignUp = show && !(show.resultAge > signSteps);
      drawSign(canvas, isSignUp ? show.hasZack : undefined, show?.command);
      drawHost(canvas, isSignUp && show.hasZack);
      for (const position of moment.pawns.keys()) {
        drawFlatPawn(canvas, paper, moment, position, 0);
        const { x, z } = findSpot(position, figureCount);
        const verdict = show?.result?.verdicts[position];
        if (!show || !isMistake(verdict) || show.resultAge > 40) continue;
        const share = Math.min(1, show.resultAge / fallSteps);
        const y = -40 + share * (paper.toY(z) - 20);
        drawBucket(canvas, paper.toX(x), y, pixelsPerMeter / 100);
      }
    },
  };
}

function drawHost(canvas: CanvasRenderingContext2D, isShouting = false): void {
  canvas.fillStyle = "#c48a4a";
  canvas.fillRect(600, 215, 130, 75);
  canvas.strokeRect(600, 215, 130, 75);
  canvas.fillStyle = "#a9bdb6";
  canvas.fillRect(620, 125, 90, 90);
  canvas.strokeRect(620, 125, 90, 90);
  canvas.fillStyle = "#8fc22f";
  canvas.fillRect(624, 88, 82, 34);
  canvas.strokeRect(624, 88, 82, 34);
  canvas.fillStyle = ink;
  canvas.fillRect(640, 145, 14, 12);
  canvas.fillRect(676, 145, 14, 12);
  canvas.fillRect(642, 178, 46, isShouting ? 26 : 5);
}

/** A star that shouts, or a disc that does not. */
function drawSign(
  canvas: CanvasRenderingContext2D,
  hasZack: boolean | undefined,
  command: Command | undefined,
): void {
  if (hasZack === undefined) return;
  const x = 440;
  canvas.beginPath();
  const corners = hasZack ? 26 : 60;
  for (let corner = 0; corner < corners; corner++) {
    const angle = (corner / corners) * 2 * Math.PI;
    const reach = hasZack ? (corner % 2 ? 92 : 138) : 88;
    canvas.lineTo(
      x + Math.cos(angle) * reach,
      signY + Math.sin(angle) * reach * (hasZack ? 0.85 : 1),
    );
  }
  canvas.closePath();
  canvas.fillStyle = hasZack ? acid : "#b9c4c2";
  canvas.fill();
  canvas.lineWidth = 7;
  canvas.strokeStyle = hasZack ? "#e5341c" : ink;
  canvas.stroke();
  canvas.strokeStyle = ink;
  if (!command) {
    const text = hasZack ? "ZACK!" : "...";
    writeFlat(canvas, text, { x, y: signY + 22, size: 66, color: bone });
    return;
  }
  canvas.save();
  canvas.translate(x, signY);
  canvas.rotate(angles[command]);
  canvas.beginPath();
  for (const [along, across] of [
    [68, 0],
    [8, -50],
    [8, -22],
    [-60, -22],
    [-60, 22],
    [8, 22],
    [8, 50],
  ] as const) {
    canvas.lineTo(along, across);
  }
  canvas.closePath();
  canvas.fillStyle = ink;
  canvas.fill();
  canvas.restore();
  if (hasZack) {
    writeFlat(canvas, "ZACK!", { x, y: signY - 66, size: 44, color: bone });
  }
}

function drawBucket(
  canvas: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  canvas.beginPath();
  canvas.moveTo(x - 24 * size, y - 50 * size);
  canvas.lineTo(x + 24 * size, y - 50 * size);
  canvas.lineTo(x + 36 * size, y);
  canvas.lineTo(x - 36 * size, y);
  canvas.closePath();
  canvas.fillStyle = "#5a6a70";
  canvas.fill();
  canvas.lineWidth = 5;
  canvas.stroke();
  canvas.fillStyle = "#4a2f1e";
  canvas.fillRect(x - 40 * size, y - 4 * size, 80 * size, 18 * size);
}
