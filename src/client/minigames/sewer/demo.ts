import {
  type Canal,
  createSewerRules,
  type SewerObstacle,
} from "../../../shared/minigames/sewer.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
} from "../../../shared/movement.ts";
import type { Demo, DemoRound } from "../minigame.ts";

const star = 0;
/**
 * In this canal, there is a pipe first and then a beam, however many surf in it.
 * After that, something hits the star, and the dreamer goes for a swim.
 */
const seed = 246;

/** So many seconds before something arrives, everybody does something. */
const reaction = 0.26;
const steering = 1;
/** A bit less than a shove reaches. */
const shoveRange = 1.7;

export const sewerDemo: Demo = {
  start(figureCount) {
    const { duck, jump, hit, exit } = findStory(play(figureCount));
    return {
      ...play(figureCount),
      star,
      length: exit + 62,
      captions: [
        { from: 0, text: "Kopf runter, da kommt ein Rohr!" },
        { from: duck + 6, text: "Schubs andere aus ihrer Spur" },
        { from: jump - 2, text: "Über Balken und Ratten springst du" },
        { from: hit - 4, text: "Jeder Treffer wirft dich zurück" },
        { from: exit - 6, text: "Nach dem dritten gehst du baden" },
      ],
    };
  },
};

type Script = Pick<DemoRound, "rules" | "steer">;

function play(figureCount: number): Script {
  // The rules draw nothing but the seed of the canal.
  const random = () => seed / 2 ** 31;
  const rules = createSewerRules({ figureCount, random });
  const { canal } = rules;
  const lanes = rules.pawns.map(({ x }) => x);
  const order = [...new Set(findOrder(canal))];
  const dreamer = findNeighbor(rules.pawns);
  /** What somebody does not see coming, by the numbers of the obstacles. */
  const isBlind = (position: number, { id }: SewerObstacle) => {
    const turn = order.indexOf(id);
    if (position === star) return turn === 2;
    return position === dreamer && turn > 0;
  };
  let hasShoved = false;

  return {
    rules,
    steer: (pawns, step) => {
      const speed = canal.speedAt(step);
      const obstacles = canal.obstaclesAt(step);
      const [pipe] = obstacles.filter(({ id }) => id === order[0]);
      const isPipeGone = pipe !== undefined && pipe.z > 1.2;
      return pawns.map((pawn, position): Input => {
        if (hasFallen(pawn)) return idle;
        const target = pawns[dreamer];
        const isAfter = position === star && isPipeGone && !hasShoved;
        if (isAfter && target && target.z === pawn.z) {
          const missing = target.x - pawn.x;
          hasShoved = Math.abs(missing) < shoveRange;
          return { ...idle, x: Math.sign(missing), shove: hasShoved };
        }
        const seen = obstacles.filter((one) => !isBlind(position, one));
        return react(pawn, lanes[position] ?? 0, seen, speed);
      });
    },
  };
}

/** When the star does something, and when somebody goes for a swim. */
function findStory({ rules, steer }: Script) {
  const story = { duck: 0, jump: 0, hit: 0, exit: 0 };
  let { pawns } = rules;
  for (let step = 1; step < 420 && !rules.isOver; step++) {
    const inputs = steer(pawns, step);
    const before = pawns;
    pawns = rules.step(pawns, inputs, step);
    const [input, pawn] = [inputs[star], pawns[star]];
    if (input && input.z > 0) story.duck ||= step;
    if (input?.jump) story.jump ||= step;
    if (pawn && pawn.velocityZ > 0) story.hit ||= step;
    const isNew = pawns.some(
      (one, position) => hasFallen(one) && !hasFallen(before[position] ?? one),
    );
    if (isNew) story.exit ||= step;
  }
  return story;
}

/** The numbers of the obstacles, as they come along in the first seconds. */
function findOrder(canal: Canal): number[] {
  const steps = Array.from({ length: 12 }, (_, index) => index * 30);
  return steps.flatMap((step) =>
    canal
      .obstaclesAt(step)
      .toSorted((one, other) => other.z - one.z)
      .map(({ id }) => id),
  );
}

/** Whoever is next to the star, so that it can shove them. */
function findNeighbor(pawns: readonly Pawn[]): number {
  const x = pawns[star]?.x ?? 0;
  const distances = pawns.map((pawn, position) =>
    position === star ? Infinity : Math.abs(pawn.x - x),
  );
  return distances.indexOf(Math.min(...distances));
}

function react(
  pawn: Pawn,
  lane: number,
  obstacles: readonly SewerObstacle[],
  speed: number,
): Input {
  const back = steerTo(pawn, lane);
  const next = obstacles.find(
    ({ z, halfDepth }) => z - halfDepth < pawn.z + 0.4,
  );
  if (!next) return back;
  const seconds = (pawn.z - next.z - next.halfDepth) / speed;
  const besides = lane - next.x;
  const isInTheWay = Math.abs(besides) < next.halfWidth + 0.5;
  if (next.kind === "FATBERG" && isInTheWay && seconds < steering) {
    return steerTo(pawn, next.x + (besides < 0 ? -1.15 : 1.15));
  }
  if (seconds > reaction) return back;
  if (next.kind === "PIPE") return { ...idle, z: 1 };
  return { ...back, jump: next.kind !== "FATBERG" && isInTheWay };
}

function steerTo({ x }: Pawn, goal: number): Input {
  const missing = goal - x;
  return { ...idle, x: Math.abs(missing) < 0.12 ? 0 : Math.sign(missing) };
}
