import {
  scrapMagnet as rules,
  type Scrap,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import type { Happening, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";

type Clock = Pick<Moment, "step" | "seenStep">;

/** So long before it can be taken, a piece is already in the air. */
export const arrivalSteps = 14;

/**
 * Up to which step something about somebody is certain. The own figure is ahead
 * of the news about everybody else.
 */
export function findNewsStep(
  position: number,
  own: number,
  { step, seenStep }: Clock,
): number {
  return position === own ? step : seenStep;
}

/** Everything that lies around or is about to land there. */
export function listScrap(
  yard: Scrapyard,
  { step }: Clock,
): readonly (Scrap & { readonly age: number })[] {
  return yard
    .stateAt(step)
    .scraps.map((scrap) => ({ ...scrap, age: step - scrap.comesAt }))
    .filter(({ age }) => age >= -arrivalSteps);
}

/** The cubes of both presses. The own one counts in the moment it is made. */
export function countCubes(
  yard: Scrapyard,
  own: number,
  { step, seenStep }: Clock,
): number {
  const latest = yard.findLatestDeliveryOf(own, step);
  const isAhead = latest !== undefined && latest.step > seenStep;
  const count = yard.stateAt(seenStep).pressed + (isAhead ? 1 : 0);
  return Math.min(yard.plan.target, count);
}

/** Whether the magnet pulls at somebody who may still get away. */
export function isPulledAt(
  yard: Scrapyard,
  position: number,
  { pawns, step }: Pick<Moment, "pawns" | "step">,
): boolean {
  const pawn = pawns[position];
  if (!pawn || !yard.isRunning(pawn, position)) return false;
  if ((yard.stateAt(step).loads[position]?.length ?? 0) === 0) return false;
  const magnet = yard.findMagnet(pawns);
  const distance = Math.hypot(pawn.x - magnet.x, pawn.z - magnet.z);
  return magnet.onSteps > 0 && distance < yard.plan.reach;
}

/** Where somebody should go next. */
export function findGoal(
  yard: Scrapyard,
  own: number,
  { pawns, step }: Pick<Moment, "pawns" | "step">,
): ScenePlace | undefined {
  const me = pawns[own];
  if (!me) return undefined;
  const { loads, scraps } = yard.stateAt(step);
  const magnet = yard.findMagnet(pawns);
  if (yard.isOperator(own)) {
    // Whoever carries the most is worth the most.
    const best = [...pawns.keys()]
      .filter((position) => yard.isRunning(pawns[position] ?? me, position))
      .toSorted(
        (one, other) => (loads[other]?.length ?? 0) - (loads[one]?.length ?? 0),
      )[0];
    const prey = best === undefined ? undefined : pawns[best];
    return prey && [prey.x, 1.2, prey.z];
  }
  if ((loads[own]?.length ?? 0) === rules.fullLoad) {
    const isGuarded = magnet.x * me.x > 0 && Math.abs(magnet.x) > 1;
    const side = (me.x < 0 ? -1 : 1) * (isGuarded ? -1 : 1);
    return [side * yard.pressX, 0.4, 0];
  }
  const [closest] = scraps
    .filter(({ comesAt }) => comesAt <= step)
    .toSorted(
      (one, other) =>
        Math.hypot(one.x - me.x, one.z - me.z) -
        Math.hypot(other.x - me.x, other.z - me.z),
    );
  return closest && [closest.x, 0.4, closest.z];
}

/** Of a warning above somebody with empty hands. */
const signHeight = 2.2;

/** Tells everything once, no matter how late the news of it arrive. */
export function createReporter(yard: Scrapyard, readOwn: () => number) {
  let wasPulled = false;

  return (moment: Moment, before: Moment): readonly Happening[] => {
    const own = readOwn();
    const happenings: Happening[] = [];
    for (const position of moment.pawns.keys()) {
      if (yard.isOperator(position)) continue;
      const [from, to] = [before, moment].map((clock) =>
        findNewsStep(position, own, clock),
      ) as [number, number];
      const isNews = (step = -Infinity) => from < step && step <= to;
      if (isNews(yard.findLatestCatch(position, to)?.step)) {
        happenings.push({ kind: "HIT", position, text: "Klebt!" });
      } else if (isNews(yard.findLatestDeliveryOf(position, to)?.step)) {
        happenings.push({ kind: "BRING", position });
      } else if (isNews(yard.findLatestPickup(position, to)?.step)) {
        const count = yard.stateAt(to).loads[position]?.length ?? 0;
        const text = `${count} von ${rules.fullLoad}`;
        happenings.push({ kind: "TAKE", position, text });
      }
    }
    const isPulled = isPulledAt(yard, own, moment);
    const me = moment.pawns[own];
    if (me && isPulled && !wasPulled) {
      // Above the tower on the head, or it covers the one who has to run.
      const count = yard.stateAt(moment.step).loads[own]?.length ?? 0;
      const at = [me.x, signHeight + count * 0.36, me.z] as const;
      happenings.push({ kind: "WARN", position: own, at, text: "Weg da!" });
    }
    wasPulled = isPulled;
    return happenings;
  };
}
