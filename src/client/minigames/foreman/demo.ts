import {
  type BeltThing,
  createForemanRules,
  findLane,
  findLaneZ,
  foreman,
  type Shift,
} from "../../../shared/minigames/foreman.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import type { Demo, DemoCaption } from "../minigame.ts";

/** Whom something is meant for: whoever pays attention, or whoever does not. */
type Target = "HERO" | "DREAMER";

interface Order {
  readonly target: Target;
  readonly isHeavy: boolean;
  /** From this step on, the cabin is on its way, */
  readonly from: number;
  /** and from this one on, it lets go. */
  readonly due: number;
}

/** What comes down, one after the other. It takes a second to arrive. */
const orders: readonly Order[] = [
  { target: "HERO", isHeavy: false, from: 24, due: 45 },
  { target: "DREAMER", isHeavy: false, from: 62, due: 85 },
  { target: "HERO", isHeavy: true, from: 150, due: 172 },
  { target: "HERO", isHeavy: false, from: 236, due: 258 },
];
/** Nobody jumps later than this many steps before a crate. */
const lastJump = 8;

const captionsForCrew: readonly DemoCaption[] = [
  { from: 0, text: "Renn, sonst zieht dich das Band weg" },
  { from: 62, text: "Kiste von oben? Spring drüber!" },
  { from: 125, text: "Wer hängen bleibt, landet im Container" },
  { from: 194, text: "Um Kühlschränke musst du herum" },
  { from: 262, text: "Bleibt nur einer oben, gewinnt ihr alle" },
];
const captionsForLeaders: readonly DemoCaption[] = [
  { from: 0, text: "Fahr über jemanden, der unten rennt" },
  { from: 48, text: "Lass was fallen! Kisten überspringt man" },
  { from: 125, text: "Wer hängen bleibt, landet im Container" },
  { from: 176, text: "Über Kühlschränke springt keiner" },
  { from: 262, text: "Fegt alle vom Band, dann gewinnt ihr" },
];

/** The same story for both sides, each seen by whoever is on it. */
export const foremanDemo: Demo = {
  start(figureCount, own) {
    const rules = createForemanRules({ figureCount });
    const { shift } = rules;
    const { leaderCount } = shift;
    const isLeader = own >= 0 && own < leaderCount;
    const star = own < 0 ? leaderCount : own;
    const boss = isLeader ? star : 0;
    const hero = isLeader ? leaderCount : star;
    // On the other side of the belt, so that everybody sees who gets caught.
    const isAtBack = hero - leaderCount < (figureCount - leaderCount) / 2;
    const dreamer = isAtBack ? figureCount - 1 : leaderCount;
    const cabin = new Cabin(boss, shift);

    return {
      rules,
      star,
      length: 336,
      captions: isLeader ? captionsForLeaders : captionsForCrew,
      steer: (pawns, step) => {
        const things = shift.thingsAt(step).filter(({ y }) => y === 0);
        return pawns.map((pawn, position): Input => {
          if (hasFallen(pawn)) return idle;
          if (position === boss) {
            const targets = { HERO: hero, DREAMER: dreamer };
            return cabin.steer(pawn, step, (target) => pawns[targets[target]]);
          }
          // The other boss has a look around first, and keeps the hands still.
          if (position < leaderCount) return wander(step);
          if (position === dreamer) return { ...idle, x: 1 };
          // Even the best one is lost if the boss of the example wants to win.
          const isCaught = isLeader && position === hero;
          return run(pawn, isCaught ? things.filter(isLight) : things);
        });
      },
    };
  },
};

const isLight = ({ kind }: BeltThing) => kind !== "FRIDGE";

/** Carries out the orders, one after the other. */
class Cabin {
  readonly #number: number;
  readonly #shift: Shift;
  #carriedOut = 0;

  constructor(number: number, shift: Shift) {
    this.#number = number;
    this.#shift = shift;
  }

  steer(
    pawn: Pawn,
    step: number,
    find: (target: Target) => Pawn | undefined,
  ): Input {
    const order = orders[this.#carriedOut];
    const target = order && step >= order.from && find(order.target);
    if (!order || !target) return idle;
    const lane = findLane(target);
    const missing = findLaneZ(lane) - pawn.z;
    if (Math.abs(missing) > 0.2) return { ...idle, z: Math.sign(missing) };
    const { isHeavy } = order;
    const isDue =
      step >= order.due &&
      this.#shift.canDrop(this.#number, lane, isHeavy, step);
    if (!isDue) return idle;
    this.#carriedOut++;
    return { ...idle, jump: !isHeavy, shove: isHeavy };
  }
}

function wander(step: number): Input {
  const isMoving = step % 90 < 12;
  return { ...idle, z: isMoving ? (step % 180 < 90 ? 1 : -1) : 0 };
}

/** Jumps over everything in time, and runs around what is too high for that. */
function run(pawn: Pawn, things: readonly BeltThing[]): Input {
  const [next] = things
    .filter(
      ({ x, z, halfWidth, halfDepth }) =>
        x - halfWidth > pawn.x && Math.abs(z - pawn.z) < halfDepth + bodyRadius,
    )
    .toSorted((one, other) => one.x - other.x);
  if (!next) return { ...idle, x: 1 };
  if (next.kind === "FRIDGE") {
    const side = next.z > pawn.z ? -1 : 1;
    const isAtEdge = Math.abs(next.z + side * foreman.laneWidth) > 3;
    return { ...idle, x: 1, z: isAtEdge ? -side : side };
  }
  const gap = next.x - next.halfWidth - pawn.x - bodyRadius;
  const steps = (gap / Math.max(1, pawn.velocityX)) * stepsPerSecond;
  return { ...idle, x: 1, jump: steps < lastJump };
}
