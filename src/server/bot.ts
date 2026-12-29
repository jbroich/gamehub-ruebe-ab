import {
  countTurfs,
  districtMap,
  rules,
  tollOf,
  type BoardMap,
  type BoardView,
  type Choice,
  type Decision,
  type ItemKind,
  itemKinds,
  worthOf,
} from "../shared/board.ts";
import { drawFrom, type Random } from "../shared/random.ts";

/**
 * What a stop is worth, in cash. Turfs decide who wins, so one is worth more
 * than it costs, and even more if a rival loses it.
 */
const turfWorth = 20;
const rivalLossWorth = 6;
const leaderLossWorth = 10;
/**
 * About what everybody gets for a stew on average. That the others get it, too,
 * is no reason for anybody to miss the fun.
 */
const stewWorth = 3;
/** Counts as much as another turf, but is lost together with the first one. */
const extensionWorth = 18;
/** Whoever has more than that has it for nothing but spending it. */
const comfort = 16;
const surplusWorth = 0.3;
/** What cash is still worth in the last round, because nobody takes it home. */
const lateCashWorth = 0.3;
/** From so many rounds before the end on, it is worth less and less. */
const lateRounds = 3;
/** Swapping for less than that is not worth the anger. */
const smallestSwapGain = 1;
/** Decides between options that are about equal, so that bots vary. */
const whim = 0.5;

/** Two walks. What is farther away is no reason to buy an item for it. */
const foreseenSteps = 2 * rules.dieFaces;

/** What an item is worth to somebody who can use it well, in cash. */
const itemWorth: Readonly<Record<ItemKind, number>> = {
  THIRD_DIE: 4,
  PADLOCK: 5,
  CROWBAR: 6,
  HAND_CART: 5,
  GLUE: 3,
  LONG_FINGERS: 6,
  SOAP: 4,
  LOADED_DIE: 6,
  BETTING_SLIP: 4,
  MOVING_VAN: 8,
};
/** Nice to have, but no reason for a detour. */
const kioskWorth = 1.5;
/** Bots do not calculate at the kiosk either, they fancy something. */
const temptation = 2;
/** What a turf ahead is worth more than one behind, if there is cash for it. */
const nearTurfWorth = 5;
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
  const chooseBest = (worthOf: (option: number) => number): number | "PASS" => {
    const rated = decision.options
      .filter((option): option is number => typeof option === "number")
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
    case "TURF":
    case "EXTEND":
      return outlook.chooseDeal(decision);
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
          (option) =>
            typeof option === "number" && outlook.isWorthUsing(option),
        ) ?? "PASS"
      );
    case "PADLOCK":
      return chooseBest((pad) => outlook.rateLock(pad));
    case "HAND_CART":
      return chooseBest((pad) => outlook.rateRide(pad));
    case "GLUE":
      return chooseBest((figure) => outlook.rateVictim(figure));
    case "LONG_FINGERS":
      return chooseBest((figure) => outlook.ratePocket(figure));
    case "LOADED_DIE":
      return chooseBest((die) => outlook.rateWalk(own.pad, die, own.cash));
    // Nobody knows who is good at a game that nobody knows yet.
    case "BETTING_SLIP":
      return drawFrom(
        random,
        decision.options.filter((option) => option !== "PASS"),
      );
    case "MOVING_VAN":
    // The first one is the farthest away.
    case "VAN_LOAD":
      return decision.options[0] ?? "PASS";
  }
}

/** Takes on whoever is ahead of the others, but only if both can pay. */
function chooseOpponent(view: BoardView, random: Random): Choice {
  const canRisk = (figure: number) =>
    (view.figures[figure]?.cash ?? 0) > rules.duelStake;
  const turfsOf = (figure: number) => countTurfs(view.turfs, figure);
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
  rateStep(to: number, stepsLeft: number, cash: number): number {
    // Whoever slips there goes no further.
    const steps = this.#view.soaps?.includes(to) ? 1 : stepsLeft;
    const toll = Math.min(this.#tollOn(to), cash);
    const left = cash - toll;
    if (steps === 1) return this.#rateStop(to, left, toll) - toll;
    const passing = this.rateWalk(to, steps - 1, left);
    const deal = this.#findDeal(to, left, toll);
    // Whoever buys here may lack the cash for something better ahead.
    const buying = deal
      ? deal.worth -
        this.#rateExpense(deal.price, left) +
        this.rateWalk(to, steps - 1, left - deal.price)
      : -Infinity;
    return Math.max(passing, buying) - toll;
  }

  /** Whether to buy or extend the turf below the own feet, or both. */
  chooseDeal({ kind, options, price = 0 }: Decision): Choice {
    const { you, turn } = this.#view;
    const { pad = 0, cash = 0 } = this.#figure(you);
    const steps = turn?.stepsLeft ?? 0;
    // Whoever buys here may lack the cash for something better ahead.
    const rateRest = (left: number) =>
      steps === 0 ? 0 : this.rateWalk(pad, steps, left);
    let best: { choice: Choice; worth: number } = {
      choice: "PASS",
      worth: rateRest(cash),
    };
    for (const choice of options) {
      if (choice === "PASS") continue;
      const isBoth = choice === "WITH_TOWER";
      const sum = price + (isBoth ? rules.extensionPrice : 0);
      if (sum > cash) continue;
      const gain =
        (kind === "EXTEND" ? 0 : this.#worthOfTurf(pad)) +
        (kind === "EXTEND" || isBoth ? extensionWorth : 0);
      const worth = gain - this.#rateExpense(sum, cash) + rateRest(cash - sum);
      if (worth > best.worth) best = { choice, worth };
    }
    return best.choice;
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
    const { you, turfs, figures } = this.#view;
    const { cash = 0, pad: place = 0 } = this.#figure(you);
    const price = rules.itemPrices[item];
    const left = cash - price;
    // Everything else can wait until the next turf is paid.
    const shortage = Math.max(0, rules.turfPrice - left);
    // Everybody owns something from the beginning, but mostly far away.
    const isUseful =
      item === "CROWBAR"
        ? turfs.some(
            ({ owner, pad }) =>
              owner !== you && this.#canReach(place, pad, foreseenSteps),
          )
        : item === "PADLOCK"
          ? turfs.some(
              ({ owner, pad }) =>
                owner === you &&
                figures.some(
                  (figure, number) =>
                    number !== you &&
                    this.#canReach(figure.pad, pad, foreseenSteps),
                ),
            )
          : item === "MOVING_VAN"
            ? this.#canTradeWell(cash - price)
            : item === "LONG_FINGERS"
              ? figures.some(
                  (figure, number) => number !== you && figure.cash >= price,
                )
              : true;
    return isUseful
      ? itemWorth[item] - this.#rateExpense(price, cash) - shortage
      : -Infinity;
  }

  isWorthUsing(option: number): boolean {
    const { round, rounds, turfs, you, figures } = this.#view;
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
          figures.some(
            (_, figure) => figure !== you && this.rateVictim(figure) >= 3,
          )
        );
      case "LONG_FINGERS":
        return (
          isLastChance ||
          figures.some(
            ({ cash }, number) => number !== you && cash >= rules.loot,
          )
        );
      case "SOAP": {
        const { pad: place = 0 } = this.#figure(you);
        return (
          isLastChance ||
          figures.some(
            ({ pad }, number) =>
              number !== you && this.#canReach(pad, place, foreseenSteps),
          )
        );
      }
      case "LOADED_DIE": {
        const { pad = 0, cash = 0 } = this.#figure(you);
        const best = Math.max(
          ...Array.from({ length: rules.dieFaces }, (_, index) =>
            this.rateWalk(pad, index + 1, cash),
          ),
        );
        return isLastChance || best - this.rateRoll(2) >= 2 * smallestItemGain;
      }
      case "BETTING_SLIP":
        return true;
      case "MOVING_VAN":
        return this.#canTradeWell(this.#figure(you).cash ?? 0);
      default:
        return false;
    }
  }

  /** Whoever has the most, because everybody loses the same at most. */
  ratePocket(figure: number): number {
    const { cash = 0 } = this.#figure(figure);
    const { turfs } = this.#view;
    return Math.min(cash, rules.loot) * 10 + countTurfs(turfs, figure);
  }

  /** Whether a foreign turf right ahead could soon get a watchtower. */
  #canTradeWell(cash: number): boolean {
    const { turfs, you } = this.#view;
    const { pad: place = 0 } = this.#figure(you);
    const isLoose = (turf: BoardView["turfs"][number]) =>
      !turf.isExtended && turf.lockedUntil === undefined;
    const isAhead = ({ pad }: { pad: number }) =>
      this.#canReach(place, pad, foreseenSteps);
    return (
      cash + nearTurfWorth >= rules.extensionPrice &&
      turfs.some(
        (turf) => turf.owner !== you && isLoose(turf) && isAhead(turf),
      ) &&
      turfs.some(
        (turf) => turf.owner === you && isLoose(turf) && !isAhead(turf),
      )
    );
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
    const turfsOf = (number: number) => countTurfs(turfs, number);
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

  /** @param credit What was paid there as a toll and counts for a takeover. */
  #rateStop(pad: number, cash: number, credit = 0): number {
    switch (this.#map.pads[pad]?.kind) {
      case "CASH":
        return rules.cashPadGain;
      case "TURF": {
        const deal = this.#findDeal(pad, cash, credit);
        return deal ? deal.worth - this.#rateExpense(deal.price, cash) : 0;
      }
      case "STEW":
        return this.#view.isStewEaten ? rules.stewLeftovers : stewWorth;
      case "KIOSK":
        return cash > rules.turfPrice ? kioskWorth : 0;
      default:
        // Swaps, duels and traps are as likely to help as to hurt.
        return 0;
    }
  }

  /** What there is to buy on a pad, if the figure can and wants to pay it. */
  #findDeal(
    pad: number,
    cash: number,
    credit: number,
  ): { worth: number; price: number } | undefined {
    if (this.#map.pads[pad]?.kind !== "TURF") return undefined;
    const turf = this.#turfOn(pad);
    const isOwn = turf?.owner === this.#view.you;
    if (isOwn && turf.isExtended) return undefined;
    const hasCrowbar = this.#figure(this.#view.you).items?.includes("CROWBAR");
    if (!isOwn && turf?.lockedUntil !== undefined && !hasCrowbar) {
      return undefined;
    }
    const saved = hasCrowbar ? rules.takeoverSurcharge : 0;
    const price = isOwn
      ? rules.extensionPrice
      : turf
        ? turf.takeoverPrice - saved - credit
        : rules.turfPrice;
    if (price > cash) return undefined;
    return { worth: this.#worthOfTurf(pad), price };
  }

  /** What it is worth to get or to extend the turf, whatever that costs. */
  #worthOfTurf(pad: number): number {
    const turf = this.#turfOn(pad);
    if (!turf) return turfWorth;
    if (turf.owner === this.#view.you) return extensionWorth;
    const { figures, turfs } = this.#view;
    const most = Math.max(
      ...figures.map((_, figure) => countTurfs(turfs, figure)),
    );
    const isLeader = countTurfs(turfs, turf.owner) === most;
    const lossWorth = isLeader ? leaderLossWorth : rivalLossWorth;
    return (turfWorth + lossWorth) * worthOf(turf);
  }

  /** How much it hurts to pay so much. */
  #rateExpense(amount: number, cash: number): number {
    const { round, rounds } = this.#view;
    const lateness = Math.max(0, 1 - (rounds - round) / lateRounds);
    const surplus = Math.min(amount, Math.max(0, cash - comfort));
    return (
      (amount - (1 - surplusWorth) * surplus) *
      (1 - (1 - lateCashWorth) * lateness)
    );
  }

  #tollOn(pad: number): number {
    const turf = this.#turfOn(pad);
    return !turf || turf.owner === this.#view.you ? 0 : tollOf(turf);
  }

  #turfOn(pad: number) {
    return this.#view.turfs.find((turf) => turf.pad === pad);
  }
}
