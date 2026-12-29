import {
  type Command,
  findOrder,
  isMistake,
  type KresseResult,
  type KresseSaysDetails,
  type Verdict,
  type Word,
} from "../../../shared/minigames/kresse-says.ts";

/** What everybody sees of her in a step, whatever the page already knows. */
export interface Show {
  /** Counts from 0. */
  readonly number: number;
  /** So many steps ago, she raised the sign. */
  readonly age: number;
  /** Only once it is on the sign, and never if she says nothing. */
  readonly word?: Word;
  /** Only once it is on the sign. */
  readonly command?: Command;
  /** For how many steps it has been there. */
  readonly commandAge: number;
  /** Only once it is decided, and since how many steps. */
  readonly result?: KresseResult;
  readonly resultAge: number;
}

/** So long, the compost is in the air. */
export const fallSteps = 8;
/** After that, everybody has seen how it went, and she takes the sign down. */
export const signSteps = 15;

export function findShow(
  { orders, results }: KresseSaysDetails,
  seenStep: number,
): Show | undefined {
  const order = findOrder(orders, seenStep);
  if (!order) return undefined;
  const { from, word, command, shownAt = Infinity } = order;
  const { endsAt = Infinity } = order;
  const number = orders.indexOf(order);
  const result = seenStep >= endsAt ? results[number] : undefined;
  return {
    number,
    age: seenStep - from,
    ...(word && seenStep >= shownAt && { word }),
    ...(command && seenStep >= shownAt && { command }),
    commandAge: seenStep - shownAt,
    ...(result && { result }),
    resultAge: seenStep - endsAt,
  };
}

/** Points come at once, but nobody loses any before the compost arrives. */
export function findShownScore(
  details: KresseSaysDetails,
  position: number,
  seenStep: number,
): number {
  const show = findShow(details, seenStep);
  if (!show) return 0;
  const before = details.results[show.number - 1]?.scores[position] ?? 0;
  if (!show.result) return before;
  const isWaiting =
    isMistake(show.result.verdicts[position]) && show.resultAge < fallSteps;
  return isWaiting ? before : (show.result.scores[position] ?? 0);
}

/** Who got compost onto the head the last time, and when it arrived there. */
export function findDirt(
  { orders, results }: KresseSaysDetails,
  position: number,
  seenStep: number,
): { count: number; age: number } {
  let count = 0;
  let age = Infinity;
  results.forEach(({ verdicts }, number) => {
    const landed = (orders[number]?.endsAt ?? Infinity) + fallSteps;
    if (seenStep < landed || !isMistake(verdicts[position])) return;
    count++;
    age = seenStep - landed;
  });
  return { count, age };
}

export const verdictWords: Readonly<Record<Verdict, string>> = {
  FIRST: "am schnellsten",
  RIGHT: "zackig",
  CALM: "steht wie Beton",
  WRONG: "falsch rum",
  LATE: "zu lahm",
  FOOLED: "reingefallen",
};
