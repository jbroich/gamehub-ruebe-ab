import {
  countWalkedSteps,
  findGateStep,
  findPlace,
  mole,
  type Side,
} from "../../../shared/minigames/mole.ts";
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
import type { MoleWatch } from "./mole-watch.ts";
import { describeTag } from "./words.ts";

const [width, height] = [1000, 700];
/** How fast the planks come closer, in meters per second. */
const walkingSpeed = 1.3;

/** The tunnel from above. They walk towards the lower edge. */
export function createFlatMole(watch: MoleWatch): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, step } = moment;
      const reach = findPlace(pawns.length - 1, pawns.length) + 1.8;
      const pixelsPerMeter = width / 2 / reach;
      const projection: Projection = {
        pixelsPerMeter,
        toX: (x) => width / 2 + x * pixelsPerMeter,
        toY: (z, above = 0) => 330 + (z - above) * pixelsPerMeter,
      };
      paper.fillStyle = "#4a382c";
      paper.fillRect(0, 0, width, height);

      const gates = watch.findGates(moment);
      const crack = watch.findCrack(moment);
      for (let gate = 0; gate < mole.gateCount; gate++) {
        const passed = gates[gate];
        const ahead = countWalkedSteps(findGateStep(gate));
        const steps = ahead - countWalkedSteps(step);
        const z = (steps / stepsPerSecond) * walkingSpeed;
        for (const side of [-1, 1] as const) {
          drawPlank(paper, projection, z, side, {
            isBroken: passed?.isCrash && passed.rotten === side,
            hasCrack:
              passed?.rotten === side ||
              (crack?.gate === gate && crack.side === side),
          });
        }
      }
      const stage = watch.findStage(moment);
      const [first] = pawns;
      if (first && (stage === "WAITING" || stage === "CARRYING")) {
        const x = first.x - findPlace(0, pawns.length);
        drawSafe(paper, projection, x, pawns.length);
      }
      for (const position of pawns.keys()) {
        drawFlatPawn(paper, projection, moment, position, 0);
        const text = describeTag(watch, position, moment);
        const x = projection.toX(pawns[position]?.x ?? 0);
        if (text) writeFlat(paper, text, { x, y: 220, size: 64, color: acid });
      }
    },
  };
}

function drawPlank(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  z: number,
  side: Side,
  {
    isBroken = false,
    hasCrack,
  }: { isBroken?: boolean | undefined; hasCrack: boolean },
): void {
  const size = 2.1 * pixelsPerMeter;
  const left = side < 0 ? toX(0) - size : toX(0);
  const top = toY(z - 0.45);
  const depth = 0.9 * pixelsPerMeter;
  paper.fillStyle = isBroken ? "#000" : "#a9814e";
  paper.fillRect(left, top, size, depth);
  paper.strokeStyle = ink;
  paper.lineWidth = 5;
  paper.strokeRect(left, top, size, depth);
  if (!hasCrack) return;
  const middle = left + size / 2;
  paper.lineWidth = 7;
  drawLine(paper, middle - 20, top, middle + 12, top + depth / 2);
  drawLine(paper, middle + 12, top + depth / 2, middle - 8, top + depth);
}

function drawSafe(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  x: number,
  figureCount: number,
): void {
  const beam = findPlace(figureCount - 1, figureCount);
  paper.strokeStyle = bone;
  paper.lineWidth = 10;
  drawLine(paper, toX(x - beam), toY(0.3), toX(x + beam), toY(0.3));
  const size = 1.2 * pixelsPerMeter;
  paper.fillStyle = "#5e6f7d";
  paper.strokeStyle = ink;
  paper.lineWidth = 7;
  paper.fillRect(toX(x) - size / 2, toY(0) - size / 2, size, size);
  paper.strokeRect(toX(x) - size / 2, toY(0) - size / 2, size, size);
}
