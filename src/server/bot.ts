import {
  districtMap,
  rules,
  type BoardMap,
  type BoardView,
  type Choice,
} from "../shared/board.ts";
import { drawFrom, type Random } from "../shared/random.ts";

/**
 * What a stop is worth, in cash. Turfs decide who wins, so one is worth more
 * than it costs, and even more if a rival loses it.
 */
const turfWorth = 20;
const rivalLossWorth = 6;
/** Swapping for less than that is not worth the anger. */
const smallestSwapGain = 1;
/** What stays in the pocket after a takeover, for the next free turf. */
const reserve = rules.turfPrice;
/** Decides between options that are about equal, so that bots vary. */
const whim = 0.5;

/**
 * Answers the decision of a figure. Sees nothing but the view a person in the
 * same place would get, so a bot knows as much as everybody else.
 */
export function chooseForBot(
  view: BoardView,
  random: Random,
  map: BoardMap = districtMap,
): Choice {
  const { decision } = view;
  const own = view.figures[view.you];
  if (!decision || !own) throw new Error("There is nothing to decide");
  const outlook = new Outlook(view, map);
  /** Prefers the option that is worth most. */
  const chooseBest = (worthOf: (option: number) => number): Choice => {
    const rated = decision.options
      .filter((option) => option !== "PASS")
      .map((option) => ({ option, worth: worthOf(option) + whim * random() }));
    const best = Math.max(...rated.map(({ worth }) => worth));
    return rated.find(({ worth }) => worth === best)?.option ?? "PASS";
  };

  switch (decision.kind) {
    case "DIE":
      return chooseBest((die) => outlook.rateWalk(own.pad, die, own.cash));
    case "WAY":
      return chooseBest((pad) =>
        outlook.rateStep(pad, view.turn?.stepsLeft ?? 0, own.cash),
      );
    case "TURF": {
      const { price = 0, fallback } = decision;
      const [pad = fallback] = decision.options;
      return outlook.canSpare(price, own.cash) ? pad : "PASS";
    }
    case "SWAP": {
      const worthOf = (figure: number) =>
        outlook.ratePlace(view.figures[figure]?.pad ?? own.pad, own.cash);
      const best = chooseBest(worthOf);
      const isBetter =
        best !== "PASS" &&
        worthOf(best) >= worthOf(view.you) + smallestSwapGain;
      return isBetter ? best : "PASS";
    }
    case "DUEL":
      return chooseOpponent(view, random);
    case "KIOSK":
    case "ITEM":
    case "PADLOCK":
    case "HAND_CART":
    case "GLUE":
      return "PASS";
  }
}

/** Takes on whoever is ahead of the others, but only if both can pay. */
function chooseOpponent(view: BoardView, random: Random): Choice {
  const canRisk = (figure: number) =>
    (view.figures[figure]?.cash ?? 0) > rules.duelStake;
  const turfsOf = (figure: number) =>
    view.turfs.filter(({ owner }) => owner === figure).length;
  const rivals = view.figures
    .map((_, figure) => figure)
    .filter((figure) => figure !== view.you && canRisk(figure));
  if (rivals.length === 0 || !canRisk(view.you)) return "PASS";
  const most = Math.max(...rivals.map(turfsOf));
  return drawFrom(
    random,
    rivals.filter((figure) => turfsOf(figure) === most),
  );
}

/** Rates places and ways for one figure, in cash. */
class Outlook {
  readonly #view: BoardView;
  readonly #map: BoardMap;

  constructor(view: BoardView, map: BoardMap) {
    this.#view = view;
    this.#map = map;
  }

  /** The best way with so many steps to go. */
  rateWalk(pad: number, steps: number, cash: number): number {
    if (steps === 0) return this.#rateStop(pad, cash);
    const ways = this.#map.pads[pad]?.next ?? [];
    return Math.max(...ways.map(({ to }) => this.rateStep(to, steps, cash)));
  }

  /** The best way that begins with a certain pad. */
  rateStep(to: number, steps: number, cash: number): number {
    const toll = Math.min(this.#tollOn(to), cash);
    return this.rateWalk(to, steps - 1, cash - toll) - toll;
  }

  /** What to expect from the next round when starting there. */
  ratePlace(pad: number, cash: number): number {
    let sum = 0;
    for (let die = 1; die <= rules.dieFaces; die++) {
      sum += this.rateWalk(pad, die, cash);
    }
    return sum / rules.dieFaces;
  }

  /** Whether a turf at this price does not ruin the figure without need. */
  canSpare(price: number, cash: number): boolean {
    const { round, rounds } = this.#view;
    // A turf never gets cheaper, and cash is worth little once it is over.
    const isBargain = price <= rules.turfPrice || round === rounds;
    return cash - price >= (isBargain ? 0 : reserve);
  }

  #rateStop(pad: number, cash: number): number {
    switch (this.#map.pads[pad]?.kind) {
      case "CASH":
        return rules.cashPadGain;
      case "TURF":
        return this.#rateTurf(pad, cash);
      default:
        // Swaps, duels and traps are as likely to help as to hurt.
        return 0;
    }
  }

  #rateTurf(pad: number, cash: number): number {
    const turf = this.#turfOn(pad);
    if (turf?.owner === this.#view.you) return 0;
    const price = turf?.takeoverPrice ?? rules.turfPrice;
    if (!this.canSpare(price, cash)) return 0;
    return turfWorth + (turf ? rivalLossWorth : 0) - price;
  }

  #tollOn(pad: number): number {
    const turf = this.#turfOn(pad);
    return turf && turf.owner !== this.#view.you ? rules.toll : 0;
  }

  #turfOn(pad: number) {
    return this.#view.turfs.find((turf) => turf.pad === pad);
  }
}
