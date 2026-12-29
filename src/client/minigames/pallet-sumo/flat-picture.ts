import {
  type Pallet,
  palletSumo as rules,
} from "../../../shared/minigames/pallet-sumo.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 84;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.78;
const heightScale = 0.6;
const width = 960;
const height = 600;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (z, up = 0) =>
    height * 0.54 + (z * depthScale - up * heightScale) * pixelsPerMeter,
};

/** Palettensumo seen from above. */
export function createFlatPalletSumo(pallet: Pallet): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { step, pawns } = moment;
      drawWater(canvas, step);
      drawPallet(canvas, pallet, step);
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        const pawn = pawns[position];
        if (!pawn) continue;
        if (hasFallen(pawn)) drawSplash(canvas, pawn);
        else drawFlatPawn(canvas, paper, moment, position, 0);
      }
    },
  };
}

function drawWater(canvas: CanvasRenderingContext2D, step: number): void {
  canvas.fillStyle = "#1d5468";
  canvas.fillRect(0, 0, width, height);
  canvas.strokeStyle = "#3d8296";
  canvas.lineWidth = 4;
  for (let wave = 0; wave < 26; wave++) {
    const x = ((wave * 173) % width) + 14 * Math.sin(step / 24 + wave);
    const y = (wave * 97) % height;
    drawLine(canvas, x, y, x + 26 + (wave % 4) * 9, y);
  }
}

function drawPallet(
  canvas: CanvasRenderingContext2D,
  pallet: Pallet,
  step: number,
): void {
  const drawBoards = (until: number, isShaking: boolean) => {
    const { center, halfWidth, halfDepth } = pallet.arenaAt(until);
    const shake = isShaking ? 3 * Math.sin(step * 2.5) : 0;
    const count = Math.round((2 * halfWidth) / rules.plankWidth);
    const top = paper.toY(center.z - halfDepth) + shake;
    const length = 2 * halfDepth * depthScale * pixelsPerMeter;
    const plank = rules.plankWidth * pixelsPerMeter;
    for (let index = 0; index < count; index++) {
      const x = paper.toX(center.x - halfWidth) + index * plank + shake;
      canvas.fillStyle = "#6b4526";
      canvas.fillRect(x, top + length, plank, 22);
      canvas.fillStyle = isShaking ? "#d95f2a" : "#cf9450";
      canvas.fillRect(x, top, plank, length);
      canvas.strokeStyle = ink;
      canvas.lineWidth = 4;
      canvas.strokeRect(x, top, plank, length);
      if (isShaking) drawWarning(canvas, x + plank / 2, top + length / 2);
    }
  };
  // Between two rounds, nobody has to be warned of anything.
  if (pallet.findInterval(step)) {
    drawBoards(step, false);
    return;
  }
  // First everything that is still there, then what will be left soon. So only
  // what is about to break keeps its warning.
  drawBoards(step, true);
  drawBoards(step + rules.announcedSteps, false);
}

/** A cross, because color alone says nothing to some. */
function drawWarning(
  canvas: CanvasRenderingContext2D,
  x: number,
  y: number,
): void {
  canvas.lineWidth = 16;
  canvas.strokeStyle = ink;
  drawLine(canvas, x - 20, y - 20, x + 20, y + 20);
  drawLine(canvas, x + 20, y - 20, x - 20, y + 20);
  canvas.lineWidth = 8;
  canvas.strokeStyle = acid;
  drawLine(canvas, x - 20, y - 20, x + 20, y + 20);
  drawLine(canvas, x + 20, y - 20, x - 20, y + 20);
}

/** Rings that grow, the deeper somebody has sunk. */
function drawSplash(canvas: CanvasRenderingContext2D, pawn: Pawn): void {
  const age = Math.min(1, -pawn.y / 20);
  canvas.strokeStyle = bone;
  canvas.lineWidth = 6 * (1 - age) + 2;
  for (const size of [40, 80]) {
    canvas.beginPath();
    canvas.ellipse(
      paper.toX(pawn.x),
      paper.toY(pawn.z),
      size * (0.4 + age),
      size * (0.4 + age) * depthScale,
      0,
      0,
      2 * Math.PI,
    );
    canvas.stroke();
  }
}
