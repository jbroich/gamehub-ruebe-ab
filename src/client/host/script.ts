import {
  type BoardEvent,
  type GameRequest,
  rules,
  worthOf,
} from "../../shared/board.ts";
import { announcements, lines } from "./lines.ts";

/** What she looks like while she says it. */
export type Mood = "TALK" | "LAUGH" | "POINT" | "BORED" | "SHOCKED";

export interface Remark {
  readonly text: string;
  readonly mood: Mood;
}

/** What everybody knows about a session, and what never changes in it. */
export interface Cast {
  /** By the number of the figure */
  readonly names: readonly string[];
  readonly rounds: number;
}

/** Figures from best to worst, equal ones share a group. */
type Ranking = readonly (readonly number[])[];

/** An occasion to say something. */
interface Occasion {
  readonly pool: readonly string[];
  readonly mood: Mood;
  /** She always has something to say about it. */
  readonly isBig?: boolean;
  /** Happens on the way, and is only worth a word now and then. */
  readonly isAside?: boolean | undefined;
  /** Whom it is about, and who has to suffer from it. */
  readonly name?: number;
  readonly other?: number | undefined;
}

/** After any remark, she lets so many small occasions pass. */
const breather = 4;
/** Every how many of the things on the way are worth a word. */
const asideShare = 3;
/** From here on, two dice are good, and up to here they are bad. */
const goodSum = 11;
const badSum = 3;
/** Earlier, being last or first does not mean anything. */
const firstSeriousRound = 3;
/** So many duels take turns, and only then one of them comes back. */
const duelKinds = Object.values(announcements).filter(
  (texts) => texts.length > 1,
).length;
/** More than all the cash there is, because turfs decide the game. */
const turfWorth = 10_000;

/**
 * Decides what Kresse says, out of nothing but what happened so far. There is no
 * chance and no clock in it: whoever knows the same events hears the same words,
 * also after a reload in the middle of the game. As everybody may see every
 * event, she cannot give anything away, either.
 */
export class Script {
  readonly #cast: Cast;
  readonly #used = new Set<string>();
  /** Changes with everything that happens, so that no two sessions are alike. */
  #blend: number;
  #waited = breather;
  readonly #cash: number[];
  /** Whose turf it is, by the number of the pad. */
  readonly #owners = new Map<number, number>();
  /** The pads of all turfs with a watchtower */
  readonly #towers = new Set<number>();
  /** Whoever was last at the beginning of a round, and not first since. */
  readonly #underdogs = new Set<number>();
  #round = 0;
  #duelCount = 0;
  /** What everybody plays or has just played. */
  #game: GameRequest["kind"] = "MINIGAME";
  #isPaid = true;

  constructor(cast: Cast) {
    this.#cast = cast;
    this.#blend = blend(1, `${cast.names.join()} ${cast.rounds}`);
    this.#cash = cast.names.map(() => rules.startCash);
  }

  /**
   * Has to get every event of the session, in the order in which they happened.
   * @param later What the page already knows about the time after that.
   */
  follow(
    event: BoardEvent,
    later: readonly BoardEvent[] = [],
  ): Remark | undefined {
    if (event.type === "ROUND_STARTED") this.#round = event.round;
    this.#forgetVerdict(event, later);
    const wasRich = this.#cash.map((cash) => cash > 0);
    this.#count(event);
    const isEmptied = (figure: number) =>
      wasRich[figure] === true && this.#cash[figure] === 0;
    const occasion =
      this.#findEmptyPockets(event, isEmptied) ??
      this.#findOccasion(event, later);
    const remark = occasion && this.#say(occasion);
    this.#blend = blend(this.#blend, JSON.stringify(event));
    return remark;
  }

  /** What she says while a game is explained. */
  announce(game: string): Remark | undefined {
    const texts = announcements[game] ?? [];
    const isDuel = texts.length > 1;
    const turn = isDuel ? Math.floor((this.#duelCount - 1) / duelKinds) : 0;
    const text = texts[Math.max(0, turn)];
    return text ? { text, mood: "TALK" } : undefined;
  }

  /** What she says about whoever has just won. The board does not know it, yet. */
  judge(ranking: Ranking): Remark | undefined {
    const verdict = this.#findVerdict(ranking);
    const line = this.#pick(verdict);
    if (!line) return undefined;
    return { text: this.#fill(line, verdict), mood: verdict.mood };
  }

  #findVerdict(ranking: Ranking): Occasion {
    const [winners = [], losers = []] = ranking;
    const isDraw = ranking.length < 2;
    const [name = 0, other = losers[0]] = winners.toSorted((a, b) => a - b);
    if (this.#game === "DUEL") {
      return isDraw
        ? { pool: lines.duelDrawn, mood: "BORED", name, other }
        : { pool: lines.duelWon, mood: "LAUGH", name, other };
    }
    if (isDraw) return { pool: lines.draw, mood: "BORED" };
    // Whoever has just taken on everybody else, and has won.
    if (this.#game === "STEW" && winners.length === 1) {
      return { pool: lines.loneWinner, mood: "SHOCKED", name };
    }
    return winners.length > 1
      ? { pool: lines.winners, mood: "TALK" }
      : { pool: lines.winner, mood: "TALK", name };
  }

  /** She has judged the last game before the board heard of its result. */
  #forgetVerdict(event: BoardEvent, later: readonly BoardEvent[]): void {
    const verdict = this.#findOldVerdict(event, later);
    const text = verdict && this.#pick(verdict);
    if (text) this.#used.add(text);
  }

  #findOldVerdict(
    event: BoardEvent,
    later: readonly BoardEvent[],
  ): Occasion | undefined {
    switch (event.type) {
      case "DUEL_WON":
        return this.#findVerdict([[event.winner], [event.loser]]);
      case "DUEL_DRAWN":
        return this.#findVerdict([[event.challenger, event.opponent]]);
      case "PAID_OUT":
        if (this.#isPaid) return undefined;
        return this.#findVerdict(listPaid(event, later));
      default:
        return undefined;
    }
  }

  /** The next line about it. Stays the same until something else happens. */
  #pick({ pool }: Occasion): string | undefined {
    const left = pool.filter((line) => !this.#used.has(line));
    return left[this.#blend % Math.max(1, left.length)];
  }

  #fill(line: string, { name = 0, other = 0 }: Occasion): string {
    const nameOf = (figure: number) => this.#cast.names[figure] ?? "Wer?";
    return line
      .replaceAll("{round}", String(this.#round))
      .replaceAll("{name}", () => nameOf(name))
      .replaceAll("{other}", () => nameOf(other));
  }

  #say(occasion: Occasion): Remark | undefined {
    // They happen so often that she would talk all the time.
    if (occasion.isAside && this.#blend % asideShare !== 0) return undefined;
    if (!occasion.isBig && this.#waited < breather) {
      this.#waited++;
      return undefined;
    }
    const line = this.#pick(occasion);
    // Rather nothing than the same joke again.
    if (!line) return undefined;
    this.#used.add(line);
    this.#waited = 0;
    return { text: this.#fill(line, occasion), mood: occasion.mood };
  }

  /** Whoever has just given away their last coin gets to hear it. */
  #findEmptyPockets(
    event: BoardEvent,
    isEmptied: (figure: number) => boolean,
  ): Occasion | undefined {
    switch (event.type) {
      case "TOLL_PAID":
      case "TURF_CLAIMED":
      case "TURF_EXTENDED":
      case "ITEM_BOUGHT":
        return isEmptied(event.figure)
          ? {
              pool: lines.broke,
              mood: "LAUGH",
              isBig: true,
              name: event.figure,
            }
          : undefined;
      case "DUEL_WON":
        return isEmptied(event.loser)
          ? {
              pool: lines.broke,
              mood: "LAUGH",
              isBig: true,
              name: event.loser,
            }
          : undefined;
      default:
        return undefined;
    }
  }

  #findOccasion(
    event: BoardEvent,
    later: readonly BoardEvent[],
  ): Occasion | undefined {
    switch (event.type) {
      case "ROUND_STARTED":
        return this.#openRound();
      case "ROLLED":
        return judgeRoll(event.figure, event.dice);
      case "CASH_FOUND":
        return { pool: lines.cash, mood: "TALK", name: event.figure };
      case "TOLL_PAID":
        return {
          pool: event.amount > 0 ? lines.toll : lines.tollEvaded,
          mood: "LAUGH",
          name: event.figure,
          other: event.owner,
        };
      case "TURF_CLAIMED":
        return {
          pool: event.isPassing ? lines.claimedInPassing : lines.claimed,
          mood: "TALK",
          name: event.figure,
          isAside: event.isPassing,
        };
      case "TURF_EXTENDED":
        return { pool: lines.extended, mood: "POINT", name: event.figure };
      case "TURF_TAKEN_OVER": {
        if (event.isExtended) {
          return {
            pool: lines.towerTaken,
            mood: "SHOCKED",
            isBig: true,
            name: event.figure,
            other: event.previousOwner,
          };
        }
        const isAboutVictim = this.#blend % 2 === 0;
        return {
          pool: isAboutVictim ? lines.robbed : lines.takeover,
          mood: isAboutVictim ? "LAUGH" : "POINT",
          // On the way, it happens too often to always say something.
          isBig: !event.isPassing,
          isAside: event.isPassing,
          name: event.figure,
          other: event.previousOwner,
        };
      }
      case "OWN_TURF_VISITED":
        return { pool: lines.ownTurf, mood: "BORED", name: event.figure };
      case "TURF_TOO_EXPENSIVE":
        return { pool: lines.tooExpensive, mood: "LAUGH", name: event.figure };
      case "SWAPPED":
        return {
          pool: lines.swap,
          mood: "POINT",
          name: event.figure,
          other: event.other,
        };
      case "TRAPPED":
        return {
          pool: lines.trap,
          mood: "SHOCKED",
          isBig: true,
          name: event.figure,
        };
      case "PASSED":
        return {
          pool: lines.passed[event.kind],
          mood: "BORED",
          name: event.figure,
        };
      case "DUEL_STARTED":
        return {
          pool: lines.duel,
          mood: "POINT",
          isBig: true,
          name: event.challenger,
          other: event.opponent,
        };
      case "STEW_STARTED":
        return {
          pool: lines.stew,
          mood: "POINT",
          isBig: true,
          name: event.figure,
        };
      case "STEW_LEFTOVERS":
        return { pool: lines.stewLeftovers, mood: "LAUGH", name: event.figure };
      case "PAID_OUT":
        return this.#findPayday(event, later);
      case "ITEM_BOUGHT":
        return { pool: lines.itemBought, mood: "TALK", name: event.figure };
      case "KIOSK_USELESS":
        return {
          pool: lines.kioskUseless[event.reason],
          mood: "LAUGH",
          name: event.figure,
        };
      case "THIRD_DIE_USED":
        return { pool: lines.thirdDie, mood: "TALK", name: event.figure };
      case "TURF_LOCKED":
        return { pool: lines.turfLocked, mood: "TALK", name: event.figure };
      case "CROWBAR_USED":
        return { pool: lines.crowbar, mood: "SHOCKED", name: event.figure };
      case "CART_RIDDEN":
        return { pool: lines.cart, mood: "POINT", name: event.figure };
      case "GLUE_SPILLED":
        return {
          pool: lines.glueSpilled,
          mood: "LAUGH",
          isBig: true,
          name: event.figure,
          other: event.other,
        };
      case "GLUE_FELT":
        return { pool: lines.glueFelt, mood: "LAUGH", name: event.figure };
      case "CASH_STOLEN":
        return {
          pool: lines.stolen,
          mood: "SHOCKED",
          isBig: true,
          name: event.figure,
          other: event.other,
        };
      case "SOAP_LAID":
        return { pool: lines.soapLaid, mood: "TALK", name: event.figure };
      case "SOAP_SLIPPED":
        return {
          pool: lines.soapSlipped,
          mood: "LAUGH",
          isBig: true,
          name: event.figure,
        };
      case "LOADED_DIE_USED":
        return { pool: lines.loadedDie, mood: "TALK", name: event.figure };
      case "BET_PLACED":
        return { pool: lines.betPlaced, mood: "TALK", name: event.figure };
      case "BET_WON":
        return { pool: lines.betWon, mood: "SHOCKED", name: event.figure };
      case "BET_LOST":
        return { pool: lines.betLost, mood: "LAUGH", name: event.figure };
      case "TURFS_TRADED":
        return {
          pool: lines.traded,
          mood: "POINT",
          isBig: true,
          name: event.figure,
          other: event.other,
        };
      case "TURF_BARRED":
        return {
          pool: lines.barred,
          mood: "LAUGH",
          name: event.figure,
          other: event.owner,
        };
      case "AWARD_ANNOUNCED":
        return {
          pool: lines.awardAnnounced[event.award],
          mood: "TALK",
          isBig: true,
        };
      case "AWARD_GIVEN":
        return {
          pool: event.figures.length > 1 ? lines.awardShared : lines.awardGiven,
          mood: "POINT",
          isBig: true,
          name: event.figures[0] ?? 0,
        };
      case "SHOW_STARTED":
        return { pool: lines.showStarted, mood: "POINT", isBig: true };
      case "AWARDS_MISSING":
        return { pool: lines.awardsMissing, mood: "BORED", isBig: true };
      case "RECKONING_STARTED":
        return { pool: lines.reckoning, mood: "TALK", isBig: true };
      case "PLACE_REVEALED":
        return { pool: lines.placeRevealed, mood: "LAUGH", isBig: true };
      case "DECIDER_STARTED":
        return { pool: lines.decider, mood: "SHOCKED", isBig: true };
      case "WINNER_REVEALED":
        return {
          pool:
            event.figures.length > 1 ? lines.finishedTogether : lines.finished,
          mood: "POINT",
          isBig: true,
          name: event.figures[0] ?? 0,
        };
      case "FINISHED":
        return { pool: lines.goodbye, mood: "BORED", isBig: true };
      // Either nothing happens, or she has already judged it on the stage.
      case "TURN_STARTED":
      case "PICKED":
      case "DECIDED":
      case "STEPPED":
      case "TEAMS_DRAWN":
      // The loot is worth more words.
      case "LONG_FINGERS_USED":
      case "MINIGAME_STARTED":
      // What it is about, she has already said.
      case "AWARD_COUNTED":
      case "DUEL_WON":
      case "DUEL_DRAWN":
        return undefined;
    }
  }

  #openRound(): Occasion {
    const common = { mood: "TALK", isBig: true } as const;
    const round = this.#round;
    const comeback = this.#findComeback();
    if (round === 1) return { ...common, pool: lines.start };
    if (round === this.#cast.rounds) return { ...common, pool: lines.last };
    if (comeback !== undefined) {
      return {
        pool: lines.comeback,
        mood: "SHOCKED",
        isBig: true,
        name: comeback,
      };
    }
    if (round === this.#cast.rounds - 1) {
      return { ...common, pool: lines.penultimate };
    }
    return { ...common, pool: lines.round };
  }

  /** Whoever is in front now, after being the very last. */
  #findComeback(): number | undefined {
    if (this.#round < firstSeriousRound) return undefined;
    const worth = this.#cash.map((cash) => cash);
    for (const [pad, owner] of this.#owners) {
      const count = worthOf({ isExtended: this.#towers.has(pad) });
      worth[owner] = (worth[owner] ?? 0) + count * turfWorth;
    }
    const findOnly = (value: number) => {
      const figures = worth.flatMap((one, figure) =>
        one === value ? [figure] : [],
      );
      return figures.length === 1 ? figures[0] : undefined;
    };
    const leader = findOnly(Math.max(...worth));
    const last = findOnly(Math.min(...worth));
    if (last !== undefined) this.#underdogs.add(last);
    return leader !== undefined && this.#underdogs.delete(leader)
      ? leader
      : undefined;
  }

  /** Everybody is paid at once, so only the first one is an occasion. */
  #findPayday(
    event: Extract<BoardEvent, { type: "PAID_OUT" }>,
    later: readonly BoardEvent[],
  ): Occasion | undefined {
    if (this.#isPaid) return undefined;
    this.#isPaid = true;
    const ranking = listPaid(event, later);
    const [winner, last] = [ranking[0]?.[0], ranking.at(-1)?.at(-1)];
    if (ranking.length < 2) return undefined;
    return { pool: lines.payday, mood: "TALK", name: winner ?? 0, other: last };
  }

  /** Keeps the books, as far as she is interested in them. */
  #count(event: BoardEvent): void {
    const pay = (figure: number, amount: number) => {
      this.#cash[figure] = (this.#cash[figure] ?? 0) + amount;
    };
    switch (event.type) {
      case "TOLL_PAID":
        pay(event.figure, -event.amount);
        pay(event.owner, event.amount);
        return;
      case "CASH_FOUND":
      case "STEW_LEFTOVERS":
      case "PAID_OUT":
        return pay(event.figure, event.amount);
      case "TURF_CLAIMED":
      case "TURF_TAKEN_OVER":
        this.#owners.set(event.pad, event.figure);
        return pay(event.figure, -event.price);
      case "TURF_EXTENDED":
        this.#towers.add(event.pad);
        return pay(event.figure, -event.price);
      case "ITEM_BOUGHT":
        return pay(event.figure, -event.price);
      case "DUEL_STARTED":
        this.#game = "DUEL";
        this.#duelCount++;
        return;
      case "STEW_STARTED":
      case "MINIGAME_STARTED":
        this.#game = event.type === "STEW_STARTED" ? "STEW" : "MINIGAME";
        this.#isPaid = false;
        return;
      case "DUEL_WON":
        pay(event.winner, event.amount);
        return pay(event.loser, -event.amount);
    }
  }
}

function judgeRoll(
  figure: number,
  dice: readonly number[],
): Occasion | undefined {
  // With three of them, there is always something to choose from.
  if (dice.length > 2) return undefined;
  const sum = dice.reduce((all, die) => all + die, 0);
  if (sum >= goodSum) {
    return { pool: lines.goodRoll, mood: "POINT", name: figure };
  }
  if (sum <= badSum) {
    return { pool: lines.badRoll, mood: "LAUGH", name: figure };
  }
  return dice[0] === dice[1]
    ? { pool: lines.doubles, mood: "BORED", name: figure }
    : undefined;
}

/** The ranking behind a payday, whose events all come at the same time. */
function listPaid(first: BoardEvent, later: readonly BoardEvent[]): Ranking {
  const groups = new Map<number, number[]>();
  for (const event of [first, ...later]) {
    if (event.type !== "PAID_OUT") break;
    const group = groups.get(event.placement);
    if (group) group.push(event.figure);
    else groups.set(event.placement, [event.figure]);
  }
  return [...groups]
    .toSorted(([one], [other]) => one - other)
    .map(([, figures]) => figures);
}

function blend(seed: number, text: string): number {
  let mixed = seed;
  for (let index = 0; index < text.length; index++) {
    mixed = Math.imul(mixed ^ text.charCodeAt(index), 16777619) >>> 0;
  }
  // The lowest bits decide, and they would hardly change without this.
  mixed ^= mixed >>> 15;
  mixed = Math.imul(mixed, 2246822519) >>> 0;
  return (mixed ^ (mixed >>> 13)) >>> 0;
}

/** The whole evening so far, in her words. */
export interface Performance {
  readonly remarks: ReadonlyMap<BoardEvent, Remark>;
  /** Knows what she says next about a game. */
  readonly script: Script;
}

/** @param history Everything since the beginning of the session. */
export function writeScript(
  history: readonly BoardEvent[],
  cast: Cast,
): Performance {
  const script = new Script(cast);
  const remarks = new Map<BoardEvent, Remark>();
  history.forEach((event, index) => {
    const isPayday = event.type === "PAID_OUT";
    const later = isPayday ? history.slice(index + 1, index + 6) : [];
    const remark = script.follow(event, later);
    if (remark) remarks.set(event, remark);
  });
  return { remarks, script };
}
