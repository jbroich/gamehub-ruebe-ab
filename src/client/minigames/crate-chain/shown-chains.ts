import {
  type Chain,
  type Chains,
  crateChain as rules,
  findBow,
  type Flight,
  type GoodsKind,
  type Hands,
} from "../../../shared/minigames/crate-chain.ts";
import {
  type Place,
  placeOnPath,
} from "../../../shared/minigames/loose-things.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { findJourneyStep } from "../journey.ts";
import type { Happening, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";

type Clock = Pick<Moment, "step" | "seenStep">;

/** Something that is lost needs so many steps to the ground. */
export const fallSteps = 9;

/** Something that is not on a truck yet. */
export interface ShownGoods {
  readonly team: 0 | 1;
  readonly id: number;
  readonly kind: GoodsKind;
  /** Whose hands hold it. Missing while it is in the air. */
  readonly holder?: number;
  /** Where it is. Whoever knows better where the hands are may ignore it. */
  readonly place: Place;
  /** For how many steps it has been flying, held or falling. */
  readonly age: number;
  readonly isLost: boolean;
  /** Whether everybody so far has caught it exactly, so that it may count twice. */
  readonly isGolden: boolean;
  /** Whether it is on its way to the own hands. */
  readonly isNext: boolean;
}

/** What somebody has to see who waits for something. */
export interface Arrival {
  readonly kind: GoodsKind;
  /** In steps. Below 0, it is almost too late. */
  readonly remaining: number;
}

/** From the hands to the ground and up again, where it stays. */
const fallGravity = 16;

/** The clock on which somebody is shown. */
export function findClock(position: number, own: number, clock: Clock): number {
  return position === own ? clock.step : clock.seenStep;
}

/** What somebody has in their hands and has just done, when they are shown. */
export function findHands(
  chains: Chains,
  position: number,
  own: number,
  clock: Clock,
): { hands: Hands; step: number } {
  const { team, place } = chains.findPlace(position);
  const step = findClock(position, own, clock);
  const hands = chains.stateAt(step)[team].hands[place];
  if (!hands) throw new Error(`Nobody stands at ${position}`);
  return { hands, step };
}

/**
 * In which step of its way something has to be shown. It leaves the hands of one
 * figure and arrives in the hands of the next one, when each of them sees it.
 */
function findFlightStep(
  chains: Chains,
  team: 0 | 1,
  { from, to, leavesAt, arrivesAt }: Flight,
  own: number,
  clock: Clock,
): number {
  return findJourneyStep(
    {
      startsAt: leavesAt,
      endsAt: arrivesAt,
      isFromOwn: chains.findPosition(team, from) === own && from >= 0,
      isToOwn: chains.findPosition(team, to) === own && to < chains.length,
    },
    clock,
  );
}

/** Everything that is on its way, no matter in whose hands. */
export function listGoods(
  chains: Chains,
  clock: Clock,
  own: number,
): ShownGoods[] {
  const present = chains.stateAt(clock.step);
  return ([0, 1] as const).flatMap((team) => {
    const latest = new Map<number, ShownGoods>();
    // In the order in which they left, so the last one that counts wins.
    for (const flight of present[team].flights) {
      const step = findFlightStep(chains, team, flight, own, clock);
      if (step < flight.leavesAt) continue;
      const shown = showFlight(chains, team, flight, step);
      const isNext =
        own >= 0 &&
        chains.findPosition(team, flight.to) === own &&
        flight.to < chains.length &&
        shown?.holder === undefined &&
        !shown?.isLost;
      if (shown) latest.set(flight.id, { ...shown, isNext });
      else latest.delete(flight.id);
    }
    return [...latest.values()];
  });
}

/** Undefined once it lies on the truck. */
function showFlight(
  chains: Chains,
  team: 0 | 1,
  flight: Flight,
  step: number,
): Omit<ShownGoods, "isNext"> | undefined {
  const { id, kind, from, to, leavesAt, arrivesAt, caughtAt, lostAt } = flight;
  const goods = { team, id, kind, isLost: false, isGolden: flight.isGolden };
  if (lostAt !== undefined && step >= lostAt) {
    const age = step - lostAt;
    const place = findFallen(chains, team, to, id, age);
    return { ...goods, place, age, isLost: true, isGolden: false };
  }
  const isSlip = from === to;
  if (step < arrivesAt && !isSlip) {
    const start = chains.findStart(team, from);
    const end = chains.findEnd(team, to);
    const bow = findBow(start, end, kind, arrivesAt - leavesAt);
    const age = step - leavesAt;
    return { ...goods, place: placeOnPath(bow, age), age };
  }
  if (to === chains.length) return undefined;
  const place = chains.findEnd(team, to);
  const isHeld = isSlip || (caughtAt !== undefined && step >= caughtAt);
  const age = step - (isHeld ? (caughtAt ?? leavesAt) : arrivesAt);
  if (!isHeld) return { ...goods, place, age };
  const holder = chains.findPosition(team, to);
  // Once it was caught, only the hands know how well.
  const isGolden = flight.wasExact ?? false;
  return { ...goods, place, age, holder, isGolden };
}

/** Bounces once, right in front of the boots, and stays there. */
function findFallen(
  chains: Chains,
  team: 0 | 1,
  to: number,
  id: number,
  age: number,
): Place {
  const { x, y, z } = chains.findEnd(team, to);
  // Depends on who looks, like everything else about where a team stands.
  const ground = rules.rows[chains.findRow(team)].y;
  const seconds = age / stepsPerSecond;
  const fall = Math.sqrt((2 * (y - ground)) / fallGravity);
  const drift = (id % 2 ? 0.5 : 0.3) * Math.min(seconds, 2 * fall);
  const after = seconds - fall;
  const up =
    after < 0
      ? y - (fallGravity / 2) * seconds * seconds
      : ground + Math.max(0, 2.4 * after - (fallGravity / 2) * after * after);
  return { x: x - drift, y: up, z: z + drift };
}

/** What comes flying towards somebody, if there is anything. */
export function findArrival(
  chains: Chains,
  position: number,
  own: number,
  clock: Clock,
): Arrival | undefined {
  const { team, place } = chains.findPlace(position);
  const chain: Chain = chains.stateAt(clock.step)[team];
  for (const flight of chain.flights) {
    if (flight.to !== place || flight.from === place) continue;
    const step = findFlightStep(chains, team, flight, own, clock);
    const isOver =
      step >= (flight.caughtAt ?? flight.lostAt ?? Infinity) ||
      step < flight.leavesAt;
    if (isOver) continue;
    return { kind: flight.kind, remaining: flight.arrivesAt - step };
  }
  return undefined;
}

/** What lies on a truck. */
export function listLoad(
  chains: Chains,
  team: 0 | 1,
  { seenStep }: Clock,
): readonly GoodsKind[] {
  return chains.stateAt(seenStep)[team].loaded;
}

/** Where the hands of somebody are, as long as something comes towards them. */
export function findHandsPlace(
  chains: Chains,
  position: number,
  clock: Clock,
): ScenePlace | undefined {
  if (!findArrival(chains, position, position, clock)) return undefined;
  const { team, place } = chains.findPlace(position);
  const { x, y, z } = chains.findEnd(team, place);
  return [x, y, z];
}

/** Tells every catch, every loss and whatever lands on a truck, once each. */
export function createReporter(chains: Chains, readOwn: () => number) {
  /** The past may still change, but nobody has to hear the same thing twice. */
  const told = new Set<string>();

  function isNew(name: string): boolean {
    const isKnown = told.has(name);
    told.add(name);
    return !isKnown;
  }

  return (clock: Clock, before: Clock): readonly Happening[] => {
    const own = readOwn();
    const happenings: Happening[] = [];
    for (const team of [0, 1] as const) {
      // Signs of the others would only cover what matters.
      if (own >= 0 && chains.findPlace(own).team !== team) continue;
      for (const flight of chains.stateAt(clock.step)[team].flights) {
        const { id, to, from, arrivesAt, caughtAt, lostAt } = flight;
        const isTruck = to === chains.length;
        // Whoever has thrown it gets the glory, whoever waits for it the shame.
        const position = chains.findPosition(team, isTruck ? from : to);
        // Trucks are shown like everybody else, a bit in the past.
        const viewer = isTruck ? -1 : own;
        const now = findClock(position, viewer, clock);
        const isDone = (step?: number) => step !== undefined && step <= now;
        // Whoever has just opened the page does not hear about the past.
        const isOld = arrivesAt < findClock(position, viewer, before) - 30;
        const name = `${team} ${id} ${from} ${to}`;
        // Signs belong to the thing, or they cover the faces.
        const { x, y, z } = chains.findEnd(team, to);
        const at = [x, y, z] as const;
        const onFloor = [x, y - rules.handHeight + 0.3, z] as const;
        if (isDone(lostAt) && isNew(`lost ${name}`) && !isOld) {
          const text = from === to ? "Flutsch!" : "Matsch!";
          happenings.push({ kind: "LOSE", position, at: onFloor, text });
        }
        if (!isDone(caughtAt) || !isNew(name) || isOld) continue;
        if (isTruck) {
          const text = flight.isGolden ? { text: "Doppelt!" } : {};
          happenings.push({ kind: "BRING", position, at, ...text });
        } else if (flight.isExact) {
          happenings.push({ kind: "TAKE", position, at, text: "Exakt!" });
        }
      }
    }
    return happenings;
  };
}
