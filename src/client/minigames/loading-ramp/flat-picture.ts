import {
  loadingRamp as rules,
  type Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import { hasFallen } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.6;
const cabDepth = 1.7;

/** Rampensau seen from above. */
export function createFlatLoadingRamp(ramp: Ramp): FlatPicture {
  const pixelsPerMeter = Math.min(76, 440 / ramp.halfWidth);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.45 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const { bayWidth, bayDepth } = rules;
  const wide = bayWidth * pixelsPerMeter;
  const deep = bayDepth * depthScale * pixelsPerMeter;
  const wallBottom = paper.toY(-bayDepth / 2);

  function drawWall(canvas: CanvasRenderingContext2D): void {
    canvas.fillStyle = "#2a2036";
    canvas.fillRect(0, 0, width, height);
    canvas.fillStyle = "#7a3a2a";
    canvas.fillRect(0, 0, width, wallBottom);
    canvas.strokeStyle = ink;
    canvas.lineWidth = 5;
    for (let bay = 0; bay < ramp.bayCount; bay++) {
      const left = paper.toX(ramp.findBayX(bay)) - wide / 2;
      canvas.fillStyle = "#d9772a";
      canvas.fillRect(left + 12, 40, wide - 24, wallBottom - 40);
      canvas.strokeRect(left + 12, 40, wide - 24, wallBottom - 40);
    }
  }

  function drawPlatform(
    canvas: CanvasRenderingContext2D,
    { bay, x, z }: { bay: number; x: number; z: number },
    step: number,
  ): void {
    const urgency = ramp.findUrgency(bay, step);
    const isBlinking = urgency > 0 && Math.floor(step / 5) % 2 === 0;
    const left = paper.toX(x) - wide / 2;
    const top = paper.toY(z - bayDepth / 2);
    canvas.fillStyle = isBlinking ? "#d9341c" : "#7f949c";
    canvas.fillRect(left + 2, top, wide - 4, deep);
    canvas.strokeStyle = ink;
    canvas.lineWidth = 5;
    canvas.strokeRect(left + 2, top, wide - 4, deep);
    canvas.fillStyle = acid;
    canvas.fillRect(left + 5, top + deep - 12, wide - 10, 9);
    if (urgency === 0 && z === 0) return;
    // The truck that is about to take it away, or has just brought it.
    canvas.fillStyle = "#2f7f92";
    const depth = cabDepth * depthScale * pixelsPerMeter;
    canvas.fillRect(left + 8, top + deep + 5, wide - 16, depth);
    canvas.strokeRect(left + 8, top + deep + 5, wide - 16, depth);
    // An arrow, because color alone says nothing to some.
    const [middle, low] = [left + wide / 2, top + deep * 0.72];
    canvas.strokeStyle = bone;
    canvas.lineWidth = 8;
    drawLine(canvas, middle, low - 46, middle, low);
    drawLine(canvas, middle - 18, low - 18, middle, low);
    drawLine(canvas, middle + 18, low - 18, middle, low);
  }

  return {
    width,
    height,
    draw(canvas, moment) {
      const { step, pawns } = moment;
      drawWall(canvas);
      for (const platform of ramp.platformsAt(step)) {
        drawPlatform(canvas, platform, step);
      }
      const star = ramp.leader;
      const leader = star === undefined ? undefined : pawns[star];
      if (leader && !hasFallen(leader)) {
        canvas.beginPath();
        const [x, y] = [paper.toX(leader.x), paper.toY(leader.z)];
        const reach = 1.05 * pixelsPerMeter;
        canvas.ellipse(x, y, reach, reach * depthScale, 0, 0, 2 * Math.PI);
        canvas.fillStyle = "#fff0a8b0";
        canvas.fill();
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
