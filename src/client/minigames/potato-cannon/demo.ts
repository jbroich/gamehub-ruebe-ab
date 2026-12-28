import {
  createPotatoCannonRules,
  potatoCannon as rules,
  type Yard,
} from "../../../shared/minigames/potato-cannon.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo, DemoRound } from "../minigame.ts";

type Place = readonly [x: number, z: number];

/** With this seed, there is a free lane right next to the covers in the middle. */
const seed = 17 / 2 ** 31;
const lane = -0.8;
const [first] = rules.columns;
/** Behind the crates there, nobody gets hit. */
const hideout: Place = [first - 1, 0.78];
/** So far from the wall, the runner in the open gets what they deserve. */
const hitAt = -2.6;
/** So long, somebody stays behind a cover, until something has hit it. */
const hidingSteps = 26;
/** When the second try begins, and when the wall is close. */
const secondTry = 118;

/**
 * First straight on, and that ends in mash. Then from cover to cover, up to the
 * wall. Whoever aims the cannon sees the same story from up there.
 */
export const potatoCannonDemo: Demo = {
  start(figureCount, own): DemoRound {
    const round = createPotatoCannonRules({ figureCount, random: () => seed });
    const { yard } = round;
    const isShooting = own >= 0 && yard.isGunner(own);
    const runner = isShooting
      ? yard.gunnerCount
      : Math.max(own, yard.gunnerCount);
    const run = createRunner(yard, runner);
    const shoot = createGunner(yard, runner);
    return {
      rules: round,
      star: isShooting ? own : runner,
      length: 285,
      captions: isShooting
        ? [
            { from: 0, text: "Rohr drehen und feuern" },
            { from: 70, text: "Treffer! Ab an den Start mit ihm" },
            { from: secondTry, text: "Kisten halten nur zwei Kartoffeln aus" },
            { from: 205, text: "An der Mauer: Ein Stein ist weg" },
          ]
        : [
            { from: 0, text: "Quer über den Hof? Schlechte Idee" },
            { from: 70, text: "Getroffen: zurück an den Start" },
            { from: secondTry, text: "Hinter Kisten passiert dir nichts" },
            { from: 205, text: "An der Mauer: Ein Stein ist weg!" },
          ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          if (position === runner) return run(pawn, step);
          if (yard.isGunner(position)) {
            return shoot(pawns, pawn, position, step);
          }
          // Everybody else waits for their turn, and cannot stand still.
          const isFidgeting = (step + position * 17) % 40 < 6;
          return { ...idle, z: isFidgeting ? (step % 80 < 40 ? 1 : -1) : 0 };
        }),
    };
  },
};

function createRunner(yard: Yard, position: number) {
  let hasBeenHit = false;
  let hidesUntil: number | undefined;

  return (me: Pawn, step: number): Input => {
    hasBeenHit ||= yard.findLatestHit(position, step) !== undefined;
    if (!hasBeenHit) {
      // Into the free lane first, and then without looking.
      return step < 14 ? idle : runTo(me, [rules.wallX + 1, lane]);
    }
    if (me.staggerSteps > 0 || step < secondTry) return idle;
    if (hidesUntil === undefined) {
      if (!isAt(me, hideout)) return runTo(me, hideout);
      hidesUntil = step + hidingSteps;
    }
    if (step < hidesUntil) return idle;
    // Not because it has to be, but because it can.
    return { ...runTo(me, [rules.wallX + 1, lane]), jump: me.x > 3 };
  };
}

function createGunner(yard: Yard, runner: number) {
  return (
    pawns: readonly Pawn[],
    me: Pawn,
    position: number,
    step: number,
  ): Input => {
    const prey = pawns[runner];
    if (!prey) return idle;
    const isHiding = isAt(prey, hideout);
    const isWorthIt = step < secondTry ? prey.x > hitAt - 2.2 : isHiding;
    const pivot = yard.pivotOf(position);
    // As long as nobody is in the open, the barrel looks into the yard.
    const [x, z] = prey.staggerSteps > 0 ? [first, 0] : [prey.x, prey.z];
    const missing = me.facingX * (z - pivot.z) - me.facingZ * (x - pivot.x);
    const isAimed = Math.abs(missing) < 0.3;
    const isReady = me.shoveCoolDownSteps === 0 && prey.staggerSteps === 0;
    return {
      ...idle,
      z: isAimed ? 0 : -Math.sign(missing),
      jump: isAimed && isReady && isWorthIt,
    };
  };
}

function isAt({ x, z }: Pawn, [goalX, goalZ]: Place): boolean {
  return Math.abs(x - goalX) < 0.25 && Math.abs(z - goalZ) < 0.25;
}

/** Changes the lane before it gets anywhere near a cover. */
function runTo(me: Pawn, [x, z]: Place): Input {
  const steer = (missing: number) =>
    Math.abs(missing) < 0.18 ? 0 : Math.sign(missing);
  const isBehindCover =
    Math.abs(me.x - hideout[0]) < 0.4 && Math.abs(me.z - hideout[1]) < 1.2;
  const isPassing = x > me.x + 1.6;
  const lined = isPassing ? lane : z;
  const isInLane = Math.abs(me.z - lined) < 0.3;
  return {
    ...idle,
    x: isBehindCover && isPassing && !isInLane ? 0 : steer(x - me.x),
    z: steer(lined - me.z),
  };
}
