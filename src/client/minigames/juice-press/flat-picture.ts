import {
  countPresses,
  findHalfWidth,
  findHoles,
  findPressX,
  juicePress as rules,
  type JuicePressDetails,
  readPress,
  type Spot,
} from "../../../shared/minigames/juice-press.ts";
import type { Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";

const width = 1040;
const height = 620;
const pixelsPerMeter = 61;
const centerZ = -0.7;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (z) => height / 2 + (z - centerZ) * pixelsPerMeter,
};

/** Saftpresse from above. The plate gets darker while it comes down. */
export function createFlatJuicePress(
  readDetails: () => JuicePressDetails,
): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { figureCount, plates, squashedAt } = readDetails();
      const { pawns, seenStep } = moment;
      canvas.fillStyle = "#8a5a3a";
      canvas.fillRect(0, 0, width, height);
      const presses = Array.from(
        { length: countPresses(figureCount) },
        (_, press) => ({
          x: findPressX(press, figureCount),
          state: readPress(pawns[press] as Pawn),
          holes: findHoles(pawns, plates, press),
        }),
      );
      const halfWidth = findHalfWidth(figureCount);
      for (const { x, holes } of presses) {
        canvas.fillStyle = "#39434d";
        fillBox(canvas, x, halfWidth);
        canvas.fillStyle = "#ffe9a0";
        for (const hole of holes) {
          canvas.beginPath();
          addHole(canvas, hole);
          canvas.fill();
        }
      }
      const drawPawn = (position: number) =>
        drawFlatPawn(canvas, paper, { ...moment, pawns }, position, 0);
      for (const position of pawns.keys()) drawPawn(position);
      for (const { x, state, holes } of presses) {
        if (state.phase !== "FALLING" && state.phase !== "DOWN") continue;
        const share = state.phase === "DOWN" ? 1 : state.phaseSteps / 12;
        canvas.fillStyle = `rgba(151, 167, 174, ${0.25 + 0.7 * share})`;
        canvas.beginPath();
        addBox(canvas, x, halfWidth);
        for (const hole of holes) addHole(canvas, hole);
        // Everything except the holes.
        canvas.fill("evenodd");
        canvas.strokeStyle = acid;
        canvas.lineWidth = 5;
        for (const hole of holes) {
          canvas.beginPath();
          addHole(canvas, hole);
          canvas.stroke();
        }
      }
      squashedAt.forEach((step, position) => {
        const pawn = pawns[position];
        if (step === null || !pawn) return;
        const age = seenStep - step;
        if (age < 0 || age > rules.flatSteps) return;
        const place = {
          x: paper.toX(pawn.x),
          y: paper.toY(pawn.z) + 14,
          size: 40,
          color: acid,
        };
        writeFlat(canvas, "PLATSCH", place);
      });
    },
  };
}

function addBox(
  canvas: CanvasRenderingContext2D,
  x: number,
  halfWidth: number,
): void {
  canvas.rect(
    paper.toX(x - halfWidth),
    paper.toY(-rules.halfDepth),
    2 * halfWidth * pixelsPerMeter,
    2 * rules.halfDepth * pixelsPerMeter,
  );
}

function fillBox(
  canvas: CanvasRenderingContext2D,
  x: number,
  halfWidth: number,
): void {
  canvas.beginPath();
  addBox(canvas, x, halfWidth);
  canvas.fill();
  canvas.strokeStyle = ink;
  canvas.lineWidth = 5;
  canvas.stroke();
}

function addHole(canvas: CanvasRenderingContext2D, { x, z }: Spot): void {
  const [atX, atY] = [paper.toX(x), paper.toY(z)];
  const radius = rules.holeRadius * pixelsPerMeter;
  canvas.moveTo(atX + radius, atY);
  canvas.arc(atX, atY, radius, 0, Math.PI * 2);
}
