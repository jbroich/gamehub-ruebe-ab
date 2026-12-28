import {
  findWave,
  isGlowing,
  type Pan,
} from "../../../shared/minigames/frying-pan.ts";
import {
  drawFlatPawn,
  drawLine,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.55;
const cold = "#7de8ff";

/** How hot everything around the cool spots is, from 0 to 1. */
export function findHeat(step: number): number {
  const wave = findWave(step);
  if (!wave) return 0;
  if (step < wave.glowsAt) {
    return (0.9 * (step - wave.from)) / (wave.glowsAt - wave.from);
  }
  if (step < wave.coolsAt) return 1;
  return Math.max(0, 0.6 - (step - wave.coolsAt) / 24);
}

/** Bratfett seen from above. */
export function createFlatFryingPan(pan: Pan): FlatPicture {
  const pixelsPerMeter = 255 / pan.radius;
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.5 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const fillRound = (
    canvas: CanvasRenderingContext2D,
    { x, z }: { x: number; z: number },
    radius: number,
    color: string,
  ) => {
    const reach = radius * pixelsPerMeter;
    const [left, top] = [paper.toX(x), paper.toY(z)];
    canvas.beginPath();
    canvas.ellipse(left, top, reach, reach * depthScale, 0, 0, 2 * Math.PI);
    canvas.fillStyle = color;
    canvas.fill();
  };

  return {
    width,
    height,
    draw(canvas, moment) {
      const { step, pawns } = moment;
      canvas.fillStyle = "#23404a";
      canvas.fillRect(0, 0, width, height);
      canvas.strokeStyle = ink;
      canvas.lineWidth = 60;
      drawLine(canvas, width / 2 + 180, 120, width, 0);
      const middle = { x: 0, z: 0 };
      fillRound(canvas, middle, pan.radius + 0.35, ink);
      const heat = findHeat(step);
      const [red, green, blue] = isGlowing(step)
        ? [255, 138, 31]
        : [62 + 150 * heat, 56 + 20 * heat, 70 - 40 * heat];
      fillRound(canvas, middle, pan.radius, `rgb(${red} ${green} ${blue})`);
      // Where it tilts to, because on paper nobody feels it.
      const slide = pan.slideAt(step);
      canvas.strokeStyle = "#f4d01c90";
      canvas.lineWidth = 10;
      const tip = { x: slide.x * 1.6, z: slide.z * 1.6 };
      drawLine(
        canvas,
        paper.toX(0),
        paper.toY(0),
        paper.toX(tip.x),
        paper.toY(tip.z),
      );
      for (const spot of pan.spotsAt(step)) {
        fillRound(canvas, spot, spot.radius + 0.28, ink);
        fillRound(canvas, spot, spot.radius + 0.2, cold);
        fillRound(canvas, spot, spot.radius + 0.08, "#33485a");
        writeFlat(canvas, String(spot.room), {
          x: paper.toX(spot.x),
          y: paper.toY(spot.z) + 14,
          size: 40,
          color: cold,
        });
      }
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        drawFlatPawn(canvas, paper, moment, position, 0);
      }
    },
  };
}
