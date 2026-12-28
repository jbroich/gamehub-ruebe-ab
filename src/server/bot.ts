import {
  districtMap,
  rules,
  type BoardMap,
  type BoardView,
  type Choice,
  type ItemKind,
  itemKinds,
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

/** What an item is worth to somebody who can use it well, in cash. */
const itemWorth: Readonly<Record<ItemKind, number>> = {
  THIRD_DIE: 5,
  PADLOCK: 5,
  CROWBAR: 5,
  HAND_CART: 8,
  GLUE: 4.5,
};
/** Nice to have, but no reason for a detour. */
const kioskWorth = 1.5;
/** Bots do not calculate at the kiosk either, they fancy something. */
const temptation = 3;
/** Better than walking by so much, or an item stays in the pocket. */
const smallestItemGain = 2;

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
    case "KIOSK": {
      const best = chooseBest(
        (option) => outlook.rateItem(option) + temptation * random(),
      );
      if (best === "PASS") return best;
      // Doubts come as easily as the temptation.
      const gain = outlook.rateItem(best) + temptation * (random() - 0.5);
      return gain > 0 ? best : "PASS";
    }
    case "ITEM":
      return (
        decision.options.find(
          (option) => option !== "PASS" && outlook.isWorthUsing(option),
        ) ?? "PASS"
      );
    case "PADLOCK":
      return chooseBest((pad) => outlook.rateLock(pad));
    case "HAND_CART":
      return chooseBest((pad) => outlook.rateRide(pad));
    case "GLUE":
      return chooseBest((figure) => outlook.rateVictim(figure));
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

  /** What the best of so many dice is worth on average. */
  rateRoll(diceCount: number): number {
    const { pad = 0, cash = 0 } = this.#figure(this.#view.you);
    const worths = Array.from({ length: rules.dieFaces }, (_, index) =>
      this.rateWalk(pad, index + 1, cash),
    ).sort((one, other) => one - other);
    let sum = 0;
    for (const [index, worth] of worths.entries()) {
      // How likely it is that none of the dice shows anything better.
      const share = (count: number) => (count / worths.length) ** diceCount;
      sum += worth * (share(index + 1) - share(index));
    }
    return sum;
  }

  /** What an item is worth on top of its price, for whoever may buy it. */
  rateItem(option: number): number {
    const item = itemKinds[option];
    if (!item) return -Infinity;
    const { you, turfs } = this.#view;
    const { cash = 0 } = this.#figure(you);
    const price = rules.itemPrices[item];
    const left = cash - price;
    // Everything else can wait until the next turf is paid.
    const shortage = Math.max(0, reserve - left);
    const foreign = turfs.filter(({ owner }) => owner !== you);
    const isUseful =
      item === "CROWBAR"
        ? foreign.length > 2
        : item === "PADLOCK"
          ? foreign.length < turfs.length
          : true;
    return isUseful ? itemWorth[item] - price - shortage : -Infinity;
  }

  isWorthUsing(option: number): boolean {
    const { round, rounds, turfs, you } = this.#view;
    const isLastChance = round === rounds;
    switch (itemKinds[option]) {
      case "THIRD_DIE":
        return (
          isLastChance ||
          this.rateRoll(3) - this.rateRoll(2) >= smallestItemGain
        );
      case "PADLOCK":
        return (
          rounds - round < rules.padlockRounds ||
          turfs.some(
            ({ pad, owner }) => owner === you && this.rateLock(pad) > 1,
          )
        );
      case "HAND_CART": {
        const best = Math.max(
          ...this.#map.pads.map((_, pad) => this.rateRide(pad)),
        );
        return best - this.rateRoll(2) >= smallestItemGain;
      }
      case "GLUE":
        return (
          rounds - round < 2 ||
          this.#view.figures.some(
            (_, figure) => figure !== you && this.rateVictim(figure) >= 3,
          )
        );
      default:
        return false;
    }
  }

  /** How many of the others may be there in their next turn, and the price. */
  rateLock(pad: number): number {
    const threats = this.#view.figures.filter(
      (figure, number) =>
        number !== this.#view.you &&
        this.#canReach(figure.pad, pad, rules.dieFaces),
    ).length;
    return threats + (this.#turfOn(pad)?.takeoverPrice ?? 0) / 100;
  }

  rateRide(pad: number): number {
    const { cash = 0 } = this.#figure(this.#view.you);
    return this.#rateStop(pad, cash);
  }

  /** Hits the leader, or whoever has something nasty in front of the feet. */
  rateVictim(figure: number): number {
    const { figures, turfs, you } = this.#view;
    if (figure === you) return -Infinity;
    const turfsOf = (number: number) =>
      turfs.filter(({ owner }) => owner === number).length;
    const most = Math.max(...figures.map((_, number) => turfsOf(number)));
    const next = this.#map.pads[this.#figure(figure).pad ?? 0]?.next ?? [];
    const kinds = next.map(({ to }) => this.#map.pads[to]?.kind);
    const annoyance = kinds.includes("TRAP")
      ? 2
      : kinds.includes("TURF")
        ? -2
        : 1;
    return annoyance + (turfsOf(figure) === most ? 2 : 0);
  }

  #figure(number: number): Partial<BoardView["figures"][number]> {
    return this.#view.figures[number] ?? {};
  }

  #canReach(from: number, to: number, steps: number): boolean {
    if (steps === 0) return false;
    const ways = this.#map.pads[from]?.next ?? [];
    return ways.some(
      (way) => way.to === to || this.#canReach(way.to, to, steps - 1),
    );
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
      case "KIOSK":
        return cash > reserve ? kioskWorth : 0;
      default:
        // Swaps, duels and traps are as likely to help as to hurt.
        return 0;
    }
  }

  #rateTurf(pad: number, cash: number): number {
    const turf = this.#turfOn(pad);
    if (turf?.owner === this.#view.you) return 0;
    const hasCrowbar = this.#figure(this.#view.you).items?.includes("CROWBAR");
    if (turf?.lockedUntil !== undefined && !hasCrowbar) return 0;
    const saved = turf && hasCrowbar ? rules.takeoverSurcharge : 0;
    const price = (turf?.takeoverPrice ?? rules.turfPrice) - saved;
    if (!this.canSpare(price, cash)) return 0;
    return turfWorth + (turf ? rivalLossWorth : 0) - price;
  }

  #tollOn(pad: number): number {
    const turf = this.#turfOn(pad);
    if (!turf || turf.owner === this.#view.you) return 0;
    return turf.lockedUntil === undefined ? rules.toll : rules.lockedToll;
  }

  #turfOn(pad: number) {
    return this.#view.turfs.find((turf) => turf.pad === pad);
  }
}
