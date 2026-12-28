import {
  countWalkedSteps,
  findGateStep,
  findPlace,
  mole,
  readSafe,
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
const red = "#e5341c";
/** How fast the planks come closer, in meters per second. */
const walkingSpeed = 1.3;
/** Everybody pulls the safe along behind them, like in the scene. */
const safeZ = -1.5;
const plankDepth = 1.3;
const safeSize = 1.2;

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
        toY: (z, above = 0) => 390 + (z - above) * pixelsPerMeter,
      };
      paper.fillStyle = "#4a382c";
      paper.fillRect(0, 0, width, height);

      const gates = watch.findGates(moment);
      const crack = watch.findCrack(moment);
      const isGone = watch.isSafeGone(moment);
      for (let gate = 0; gate < mole.gateCount; gate++) {
        const passed = gates[gate];
        if (!passed && isGone) break;
        const ahead = countWalkedSteps(findGateStep(gate));
        const steps = ahead - countWalkedSteps(step);
        const z = safeZ + (steps / stepsPerSecond) * walkingSpeed;
        const known = passed?.rotten ?? (crack?.gate === gate ? crack.side : 0);
        const isNext = gate === gates.length && watch.isChoosing(moment);
        for (const side of [-1, 1] as const) {
          drawPlank(paper, projection, z, side, {
            isBroken: passed?.isCrash === true && known === side,
            sign: known === 0 ? "?" : known === side ? "X" : "",
          });
        }
        if (!isNext) continue;
        const goal = watch.findGoal(moment);
        const { x } = readSafe(pawns);
        drawTrack(paper, projection, [x, safeZ], [goal, z]);
      }
      const stage = watch.findStage(moment);
      if (stage === "WAITING" || stage === "CARRYING") {
        const { x } = readSafe(pawns);
        for (const position of pawns.keys()) {
          const end = pawns[position]?.x ?? 0;
          const isTight = watch.findPull(position, moment) !== 0;
          drawRope(paper, projection, x, end, isTight);
        }
        drawSafe(paper, projection, x);
      }
      for (const position of pawns.keys()) {
        drawFlatPawn(paper, projection, moment, position, 0);
        const text = describeTag(watch, position, moment);
        const x = projection.toX(pawns[position]?.x ?? 0);
        if (text) writeFlat(paper, text, { x, y: 270, size: 84, color: acid });
      }
    },
  };
}

function drawPlank(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  z: number,
  side: Side,
  { isBroken, sign }: { isBroken: boolean; sign: "" | "?" | "X" },
): void {
  const size = 2.1 * pixelsPerMeter;
  const left = side < 0 ? toX(0) - size : toX(0);
  const top = toY(z - plankDepth / 2);
  const depth = plankDepth * pixelsPerMeter;
  paper.fillStyle = isBroken ? "#000" : sign === "X" ? red : "#a9814e";
  paper.fillRect(left, top, size, depth);
  paper.strokeStyle = ink;
  paper.lineWidth = 5;
  paper.strokeRect(left, top, size, depth);
  if (isBroken || !sign) return;
  const place = { x: left + size / 2, y: top + depth / 2 };
  writeFlat(paper, sign, { ...place, size: depth * 0.85, color: bone });
}

/** Where the safe will be if everybody goes on like this. */
function drawTrack(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  [x, z]: readonly [x: number, z: number],
  [goalX, goalZ]: readonly [x: number, z: number],
): void {
  const size = safeSize * pixelsPerMeter;
  paper.strokeStyle = acid;
  paper.lineWidth = 8;
  for (const side of [-safeSize / 2, safeSize / 2]) {
    drawLine(paper, toX(x + side), toY(z), toX(goalX + side), toY(goalZ));
  }
  paper.strokeRect(toX(goalX) - size / 2, toY(goalZ) - size / 2, size, size);
}

/** Straight if somebody pulls at it, and otherwise it hangs down. */
function drawRope(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  safeX: number,
  x: number,
  isTight: boolean,
): void {
  const from = [toX(safeX), toY(safeZ)] as const;
  const to = [toX(x), toY(0)] as const;
  const sag = isTight ? 0 : 0.5 * pixelsPerMeter;
  const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + sag] as const;
  paper.strokeStyle = "#d9b36c";
  paper.lineWidth = isTight ? 11 : 6;
  drawLine(paper, ...from, ...middle);
  drawLine(paper, ...middle, ...to);
}

function drawSafe(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  x: number,
): void {
  const size = safeSize * pixelsPerMeter;
  const [left, top] = [toX(x) - size / 2, toY(safeZ) - size / 2];
  paper.fillStyle = "#5e6f7d";
  paper.strokeStyle = ink;
  paper.lineWidth = 7;
  paper.fillRect(left, top, size, size);
  paper.strokeRect(left, top, size, size);
}
