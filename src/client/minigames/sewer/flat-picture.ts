import {
  type Canal,
  findRowZ,
  sewer,
  type SewerObstacle,
} from "../../../shared/minigames/sewer.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 64;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.5;
const heightScale = 0.6;
const ledgeWidth = 0.7 * pixelsPerMeter;
/** So far ahead, the canal is visible. */
const sight = 21;
const nearest = findRowZ(sewer.rowCount - 1) + 1.6;
const pictureHeight = Math.round(toY(nearest));
/** Between two marks on the ledge, in meters. */
const markLength = 2;

function toY(z: number, height = 0): number {
  return ((z + sight) * depthScale - height * heightScale) * pixelsPerMeter;
}

/** The canal from above, as wide as it is in this round. */
interface Sheet extends Projection {
  readonly width: number;
  readonly halfWidth: number;
}

/** Kanalratte seen from above. */
export function createFlatSewer(canal: Canal): FlatPicture {
  const { halfWidth } = canal;
  const sheet: Sheet = {
    halfWidth,
    width: 2 * (halfWidth * pixelsPerMeter + ledgeWidth),
    pixelsPerMeter,
    toX: (x) => ledgeWidth + (x + halfWidth) * pixelsPerMeter,
    toY,
  };
  return {
    width: sheet.width,
    height: pictureHeight,
    draw(paper, moment) {
      const distance = canal.distanceAt(moment.step);
      drawCanal(paper, sheet, distance, canal.bendAt(distance));
      const isOver = moment.phase === "RANKING";
      const obstacles = isOver ? [] : canal.obstaclesAt(moment.step);
      // Whoever is further away comes first, and pipes are above everybody.
      const things = [
        ...obstacles
          .filter(({ z }) => z > -sight && z < nearest)
          .map((obstacle) => ({
            order: obstacle.kind === "PIPE" ? obstacle.z + 0.8 : obstacle.z,
            draw: () => drawObstacle(paper, sheet, obstacle),
          })),
        ...moment.pawns.map((pawn, position) => ({
          order: pawn.z,
          draw: () => drawFlatPawn(paper, sheet, moment, position, 0),
        })),
      ];
      things.sort((one, other) => one.order - other.order);
      for (const thing of things) thing.draw();
    },
  };
}

function drawCanal(
  paper: CanvasRenderingContext2D,
  { width, toX }: Sheet,
  distance: number,
  bend: number,
): void {
  paper.fillStyle = "#23543f";
  paper.fillRect(0, 0, width, pictureHeight);
  // The current leans to where the bend pushes everybody.
  paper.strokeStyle = "#3f7d4a";
  paper.lineWidth = 6;
  const lean = -bend * 60;
  const gap = 3;
  for (let lane = 0; lane < 12; lane++) {
    const x = ((lane + 0.5) * width) / 12;
    const first = -sight + ((distance + lane * 1.7) % gap);
    for (let z = first; z < nearest; z += gap) {
      drawLine(paper, x, toY(z), x + lean, toY(z + 0.9));
    }
  }
  for (const left of [0, width - ledgeWidth]) {
    paper.fillStyle = "#6d7a6c";
    paper.fillRect(left, 0, ledgeWidth, pictureHeight);
    const edge = left === 0 ? ledgeWidth - 12 : left;
    paper.fillStyle = ink;
    paper.fillRect(edge, 0, 12, pictureHeight);
    paper.fillStyle = acid;
    const first = -sight - markLength + (distance % markLength);
    for (let z = first; z < nearest; z += markLength) {
      const long = (markLength / 2) * depthScale * pixelsPerMeter;
      paper.fillRect(edge, toY(z), 12, long);
    }
  }
  // Three rows, so everybody sees how many tries are left.
  paper.strokeStyle = "#ffffff30";
  paper.lineWidth = 3;
  paper.setLineDash([12, 14]);
  for (let row = 1; row < sewer.rowCount; row++) {
    const y = toY((findRowZ(row - 1) + findRowZ(row)) / 2);
    drawLine(paper, toX(-100), y, width, y);
  }
  paper.setLineDash([]);
}

function drawObstacle(
  paper: CanvasRenderingContext2D,
  sheet: Sheet,
  obstacle: SewerObstacle,
): void {
  switch (obstacle.kind) {
    case "PIPE":
      return drawPipe(paper, sheet, obstacle);
    case "BEAM":
      return drawBeam(paper, sheet, obstacle);
    case "FATBERG":
      return drawFatberg(paper, sheet, obstacle);
    case "RATS":
      return drawRats(paper, sheet, obstacle);
  }
}

function drawPipe(
  paper: CanvasRenderingContext2D,
  { width }: Sheet,
  { z }: SewerObstacle,
): void {
  // The shadow on the water shows when it is time to duck.
  paper.fillStyle = "#0007";
  paper.fillRect(ledgeWidth, toY(z) - 10, width - 2 * ledgeWidth, 20);
  const top = toY(z, 1.9);
  drawBox(paper, 0, top, width, 40, "#c9402a");
  writeArrows(paper, width, top + 20, -1);
}

function drawBeam(
  paper: CanvasRenderingContext2D,
  { width, toX, halfWidth }: Sheet,
  { z, top: height }: SewerObstacle,
): void {
  const y = toY(z, height);
  const long = 2 * halfWidth * pixelsPerMeter;
  drawBox(paper, toX(-halfWidth), y, long, 34, "#c48a4a");
  writeArrows(paper, width, y + 17, 1);
}

/** @param direction Up at 1, over it, and down at -1, below it. */
function writeArrows(
  paper: CanvasRenderingContext2D,
  width: number,
  y: number,
  direction: number,
): void {
  const count = 3;
  for (let arrow = 0; arrow < count; arrow++) {
    const x = ((arrow + 0.5) * width) / count;
    drawBox(paper, x - 24, y - 17, 48, 34, acid);
    paper.beginPath();
    paper.moveTo(x, y - 12 * direction);
    paper.lineTo(x + 15, y + 9 * direction);
    paper.lineTo(x - 15, y + 9 * direction);
    paper.closePath();
    paper.fillStyle = ink;
    paper.fill();
  }
}

function drawFatberg(
  paper: CanvasRenderingContext2D,
  { toX }: Sheet,
  { x, z }: SewerObstacle,
): void {
  const middle = toX(x);
  for (const [across, height, radius, color] of [
    [0, 0.3, 38, "#d8c684"],
    [-0.25, 0.9, 27, "#efe4b4"],
    [0.25, 1, 27, "#e3d49a"],
    [0, 1.6, 23, "#efe4b4"],
  ] as const) {
    const [left, y] = [middle + across * pixelsPerMeter, toY(z, height)];
    drawBall(paper, left, y, radius, color);
  }
}

function drawRats(
  paper: CanvasRenderingContext2D,
  { toX }: Sheet,
  { x, z, halfWidth }: SewerObstacle,
): void {
  const long = 2 * halfWidth * pixelsPerMeter;
  drawBox(paper, toX(x - halfWidth), toY(z), long, 14, "#d59a56");
  for (const across of [-0.38, 0, 0.38]) {
    const middle = toX(x + across);
    for (const ear of [-7, 7]) {
      drawBall(paper, middle + ear, toY(z, 0.55), 5, "#d98a86");
    }
    drawBall(paper, middle, toY(z, 0.3), 13, "#6f5f6d");
  }
}

function drawBox(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
): void {
  paper.fillStyle = color;
  paper.fillRect(x, y, width, height);
  paper.strokeStyle = ink;
  paper.lineWidth = 4;
  paper.strokeRect(x, y, width, height);
}

function drawBall(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  paper.beginPath();
  paper.arc(x, y, radius, 0, 2 * Math.PI);
  paper.fillStyle = color;
  paper.fill();
  paper.strokeStyle = ink;
  paper.lineWidth = 4;
  paper.stroke();
}
