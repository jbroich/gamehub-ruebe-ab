import {
  countGuards,
  findBeams,
  findYard,
  floodlight as rules,
  type FloodlightDetails,
  readThief,
} from "../../../shared/minigames/floodlight.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";

const width = 1040;
const height = 620;
const pixelsPerMeter = 56;
const centerZ = -0.75;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (z) => height / 2 + (z - centerZ) * pixelsPerMeter,
};

/** Flutlicht from above, which is how the guards see it anyway. */
export function createFlatFloodlight(
  readDetails: () => FloodlightDetails,
): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { figureCount } = readDetails();
      const yard = findYard(figureCount);
      canvas.fillStyle = "#2c3a4c";
      canvas.fillRect(0, 0, width, height);
      canvas.fillStyle = "#54586a";
      canvas.fillRect(0, paper.toY(yard.safeZ), width, height);
      canvas.fillStyle = "#6a4038";
      canvas.fillRect(0, 0, width, paper.toY(yard.backZ));
      drawLights(canvas, moment.pawns);
      canvas.strokeStyle = ink;
      canvas.lineWidth = 4;
      const box = (x: number, z: number, wide: number, deep: number) => {
        const [left, top] = [paper.toX(x - wide / 2), paper.toY(z - deep / 2)];
        const size = [wide * pixelsPerMeter, deep * pixelsPerMeter] as const;
        canvas.fillRect(left, top, ...size);
        canvas.strokeRect(left, top, ...size);
      };
      canvas.fillStyle = "#2f6f8a";
      for (const { x, z, halfWidth, halfDepth } of yard.containers) {
        box(x, z, halfWidth * 2, halfDepth * 2);
      }
      canvas.fillStyle = "#d8b06a";
      for (const { x, z } of yard.piles) box(x, z - 0.4, 1.7, 0.5);
      // From above, nobody sees how high the wall is.
      const pawns = moment.pawns.map((pawn, position) =>
        position < countGuards(figureCount)
          ? { ...pawn, y: 0, z: yard.backZ - 0.35, ride: undefined }
          : pawn,
      );
      for (const [position, pawn] of pawns.entries()) {
        const { x, z } = pawn;
        drawFlatPawn(canvas, paper, { ...moment, pawns }, position, 0);
        if (position < countGuards(figureCount)) continue;
        const { hasLoot, litSteps } = readThief(pawn);
        drawDanger(canvas, x, z, litSteps / rules.catchSteps);
        if (!hasLoot) continue;
        canvas.fillStyle = "#d8b06a";
        box(x + 0.35, z - 0.35, 0.4, 0.3);
      }
    },
  };
}

/** Fills up as long as somebody stands in the light. */
function drawDanger(
  canvas: CanvasRenderingContext2D,
  x: number,
  z: number,
  share: number,
): void {
  if (share <= 0) return;
  const from = -Math.PI / 2;
  canvas.beginPath();
  canvas.arc(
    paper.toX(x),
    paper.toY(z),
    0.72 * pixelsPerMeter,
    from,
    from + share * Math.PI * 2,
  );
  canvas.strokeStyle = "#e8321e";
  canvas.lineWidth = 9;
  canvas.stroke();
}

function drawLights(
  canvas: CanvasRenderingContext2D,
  pawns: Parameters<FlatPicture["draw"]>[1]["pawns"],
): void {
  for (const { x, z } of findBeams(pawns)) {
    const radius = rules.light.radius * pixelsPerMeter;
    canvas.beginPath();
    canvas.arc(paper.toX(x), paper.toY(z), radius, 0, Math.PI * 2);
    canvas.fillStyle = "rgba(255, 233, 138, 0.8)";
    canvas.fill();
    canvas.strokeStyle = acid;
    canvas.lineWidth = 6;
    canvas.stroke();
  }
}
