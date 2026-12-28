import {
  createScrapMagnetRules,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo, DemoRound } from "../minigame.ts";

/** Three pieces are in somebody's hands by then, */
const fullFrom = 44;
/** and the first cube is ready. Before that, nobody disturbs them. */
const huntsFrom = 110;
/** About when the battery is empty. */
const fallsFrom = 185;
/** So long, somebody hangs up there. The battery would last a bit longer. */
const longestPull = 52;

/**
 * Somebody fills their arms and makes a cube. When they try it again, the magnet
 * comes. Whoever will fly it sees the same story from up there.
 */
export const scrapMagnetDemo: Demo = {
  start(figureCount, own): DemoRound {
    // The rules draw nothing but the seed.
    const rules = createScrapMagnetRules({ figureCount, random: () => 0.31 });
    const { yard } = rules;
    const runner = yard.operatorCount;
    const isFlying = own >= 0 && yard.isOperator(own);
    return {
      rules,
      star: isFlying ? own : runner,
      length: 270,
      captions: isFlying
        ? [
            { from: 0, text: "Mit leeren Händen klebt keiner" },
            { from: huntsFrom, text: "Drüberfliegen, Strom an" },
            { from: fallsFrom, text: "Strom weg, und alles fällt runter" },
          ]
        : [
            { from: 0, text: "Drei Teile Schrott einsammeln" },
            { from: fullFrom, text: "Ab in die Presse: ein Würfel!" },
            { from: huntsFrom, text: "Der Magnet zieht an allem Metall" },
            { from: fallsFrom, text: "Strom weg, und alles fällt runter" },
          ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          if (yard.isOperator(position)) {
            return fly(yard, pawns, position, runner, step);
          }
          // The others only join in later, so that everybody looks at the right one.
          const isActive = position === runner || step > fallsFrom;
          return isActive ? collect(yard, pawn, position, step) : idle;
        }),
    };
  },
};

function collect(
  yard: Scrapyard,
  me: Pawn,
  position: number,
  step: number,
): Input {
  const { loads, scraps } = yard.stateAt(step - 1);
  if ((loads[position]?.length ?? 0) === 3) {
    return runTo(me, me.x < 0 ? -yard.pressX - 1 : yard.pressX + 1, 0);
  }
  const [closest] = scraps
    .filter(({ comesAt }) => comesAt < step)
    .toSorted((one, other) => findDistance(one, me) - findDistance(other, me));
  return closest ? runTo(me, closest.x, closest.z) : idle;
}

function fly(
  yard: Scrapyard,
  pawns: readonly Pawn[],
  position: number,
  runner: number,
  step: number,
): Input {
  const prey = pawns[runner];
  if (!prey || step < huntsFrom) return idle;
  const magnet = yard.findMagnet(pawns);
  const isLoaded = (yard.stateAt(step - 1).loads[runner]?.length ?? 0) > 0;
  const isClose = findDistance(prey, magnet) < 1.5;
  const isHanging = prey.ride !== undefined;
  const keys = isHanging ? idle : runTo(magnet, prey.x, prey.z);
  return {
    ...(position === 0 ? keys : idle),
    jump:
      yard.hasSwitch(position) &&
      magnet.onSteps < longestPull &&
      ((isLoaded && isClose) || isHanging),
  };
}

function runTo(me: { x: number; z: number }, x: number, z: number): Input {
  const steer = (missing: number) =>
    Math.abs(missing) < 0.2 ? 0 : Math.sign(missing);
  return { ...idle, x: steer(x - me.x), z: steer(z - me.z) };
}

function findDistance(
  one: { x: number; z: number },
  other: { x: number; z: number },
): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
