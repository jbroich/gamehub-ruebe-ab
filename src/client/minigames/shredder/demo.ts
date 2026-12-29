import {
  type Belt,
  type BeltItem,
  createShredderRules,
  shredder,
} from "../../../shared/minigames/shredder.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  type Input,
  type Pawn,
} from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

const star = 0;
/**
 * By the number of figures. On these belts, the first row brings a crate for the
 * star and one for somebody else, who does not see it. The second row brings
 * another one, to go around.
 */
const seeds: Readonly<Record<number, number>> = {
  2: 26,
  3: 1764,
  4: 4589,
  5: 489,
  6: 242,
};

/** From here on, the star is after whoever runs next to it. */
const shoveFrom = 180;
const shoveUntil = 235;
/** A bit less than a shove reaches. */
const shoveRange = 1.6;
/** In meters before the crate, for whoever pays attention. */
const jumpDistance = 1.3;
const dodgeDistance = 2.6;

export const shredderDemo: Demo = {
  start(figureCount) {
    const seed = seeds[figureCount] ?? 1;
    const rules = createShredderRules({
      figureCount,
      // The rules draw nothing but the seed of the belt.
      random: () => seed / 2 ** 31,
    });
    const { belt } = rules;
    const isPair = figureCount === 2;
    const dreamer = isPair ? 1 : findDreamer(belt, rules.pawns);
    /** What the star jumps over, because it is the first one. */
    let first: number | undefined;
    let hasShoved = false;

    /** Over the first crate and around all others, and then for the neighbor. */
    function steerStar(pawns: readonly Pawn[], step: number): Input {
      const pawn = pawns[star] as Pawn;
      const items = belt.itemsAt(step);
      const next = findNext(items, pawn);
      first ??= next?.id;
      const run = { ...idle, z: 1 };
      if (next && next.id === first) {
        return { ...run, jump: isClose(next, pawn, jumpDistance) };
      }
      if (next && isClose(next, pawn, dodgeDistance)) {
        return { ...run, x: findFreeSide(items, belt, pawn, next) };
      }
      const target = findNeighbor(pawns, star);
      const isAfter = step >= shoveFrom && step < shoveUntil && !hasShoved;
      if (isPair || !isAfter || !target) return run;
      const x = Math.sign(target.x - pawn.x);
      const distance = Math.hypot(target.x - pawn.x, target.z - pawn.z);
      hasShoved = distance < shoveRange;
      return { ...run, x, z: hasShoved ? 0 : 1, shove: hasShoved };
    }

    return {
      rules,
      star,
      length: isPair ? 290 : 330,
      captions: [
        { from: 0, text: "Renn gegen das Band!" },
        { from: 42, text: "Eine Kiste? Spring drüber oder weich aus" },
        { from: 118, text: "Wer hängen bleibt, wird Salat" },
        ...(isPair
          ? []
          : [{ from: shoveFrom - 5, text: "Schubsen wirft andere zurück" }]),
        {
          from: isPair ? 170 : 250,
          text: "Wer als Letztes am Stück ist, gewinnt",
        },
      ],

      steer: (pawns, step) =>
        pawns.map((pawn, position): Input => {
          if (hasFallen(pawn)) return idle;
          if (position === star) return steerStar(pawns, step);
          // Two of them have so much room that nobody gets stuck.
          if (isPair && step > 45) return idle;
          const next = findNext(belt.itemsAt(step), pawn);
          const jump =
            position !== dreamer && isClose(next, pawn, jumpDistance);
          return { ...idle, z: 1, jump };
        }),
    };
  },
};

/** Whoever else gets something in the way first. */
function findDreamer(belt: Belt, pawns: readonly Pawn[]): number {
  const row = belt.itemsAt(0);
  return pawns.findIndex(
    (pawn, position) => position !== star && findNext(row, pawn),
  );
}

function findNext(items: readonly BeltItem[], pawn: Pawn) {
  return items
    .filter(
      (item) =>
        item.z - item.halfDepth > pawn.z &&
        Math.abs(item.x - pawn.x) < item.halfWidth + bodyRadius,
    )
    .toSorted((one, other) => one.z - other.z)[0];
}

function isClose(
  item: BeltItem | undefined,
  pawn: Pawn,
  distance: number,
): boolean {
  // Whoever is already on top of it runs on.
  if (!item || pawn.y > 0) return false;
  return item.z - item.halfDepth - pawn.z - bodyRadius < distance;
}

/** On which side nothing else comes along, -1 or 1. */
function findFreeSide(
  items: readonly BeltItem[],
  { halfWidth }: Belt,
  pawn: Pawn,
  { x, z }: BeltItem,
): number {
  const isFree = (side: number) => {
    const goal = x + side * shredder.laneWidth;
    return (
      Math.abs(goal) < halfWidth &&
      !items.some(
        (item) =>
          Math.abs(item.x - goal) < item.halfWidth && Math.abs(item.z - z) < 2,
      )
    );
  };
  const closer = pawn.x < x ? -1 : 1;
  return isFree(closer) ? closer : -closer;
}

/** The closest one who is still in reach of a few steps. */
function findNeighbor(
  pawns: readonly Pawn[],
  position: number,
): Pawn | undefined {
  const own = pawns[position];
  if (!own) return undefined;
  return pawns
    .filter((pawn, index) => index !== position && !hasFallen(pawn))
    .toSorted(
      (one, other) => Math.abs(one.x - own.x) - Math.abs(other.x - own.x),
    )[0];
}
