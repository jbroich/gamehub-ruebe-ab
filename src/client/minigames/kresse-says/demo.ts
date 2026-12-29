import {
  type Command,
  createKresseSaysRules,
  isMeant,
  type Order,
  readAction,
} from "../../../shared/minigames/kresse-says.ts";
import { idle, type Input } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo, DemoCaption, DemoRound } from "../minigame.ts";

/**
 * She means it, then the word is wrong, then she means it, and then there is no
 * word at all. All four commands appear once. Found by trying all of them.
 */
const seed = 584;
/** How long everybody else needs to understand something. */
const delays = [15, 13, 17, 14, 16] as const;
const starDelay = 10;

const keys: Readonly<Record<Command, Input>> = {
  LEFT: { ...idle, x: -1 },
  RIGHT: { ...idle, x: 1 },
  JUMP: { ...idle, z: -1 },
  DUCK: { ...idle, z: 1 },
};

export const kresseSaysDemo: Demo = {
  start(figureCount, own) {
    // What happens when is only known after it has been played once.
    const captions = findCaptions(create(figureCount, own));
    return { ...create(figureCount, own), captions };
  },
};

type Play = Omit<DemoRound, "captions">;

function create(figureCount: number, own: number): Play {
  const rules = createKresseSaysRules({
    figureCount,
    random: createRandom(seed),
  });
  const star = Math.max(0, own);

  /** Somebody else falls for the first trick, and the star for the second. */
  function isFooled(position: number, number: number): boolean {
    const victim = (star + 1) % figureCount;
    return number === 1 ? position === victim : position === star;
  }

  return {
    rules,
    star,
    length: 359,
    steer: (pawns, step) => {
      const { orders } = rules.details as { orders: readonly Order[] };
      const order = orders.at(-1);
      return pawns.map((pawn, position) => {
        const { command, shownAt = Infinity } = order ?? {};
        if (!order || !command) return idle;
        const number = orders.length - 1;
        const wait =
          position === star ? starDelay : (delays[position % 5] ?? 0);
        const isMoving = isMeant(order) || isFooled(position, number);
        const isPressing = step >= shownAt + wait && step < shownAt + wait + 5;
        const action = readAction(pawn);
        const isDone = action !== undefined && action.steps > 5;
        return isMoving && isPressing && !isDone ? keys[command] : idle;
      });
    },
  };
}

function findCaptions({ rules, steer, length }: Play): DemoCaption[] {
  const texts = [
    "ZACK! steht drauf: sofort machen, was der Pfeil zeigt",
    "Das ist nicht ZACK: still stehen!",
    "Wer als Erster dran ist, kriegt das Doppelte",
    "Gar kein Wort, und trotzdem gezuckt: Kompost!",
  ];
  const captions: DemoCaption[] = [{ from: 0, text: texts[0] ?? "" }];
  let { pawns } = rules;
  for (let step = 1; step <= length; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    const { orders } = rules.details as { orders: readonly Order[] };
    const text = texts[orders.length - 1];
    if (text && orders.length > captions.length) {
      captions.push({ from: step, text });
    }
  }
  return captions;
}
