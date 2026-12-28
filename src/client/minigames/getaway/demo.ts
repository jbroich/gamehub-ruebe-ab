import {
  type Chaser,
  createGetawayRules,
  findJob,
  type GetawayDetails,
  type Plan,
} from "../../../shared/minigames/getaway.ts";
import { idle, type Pawn } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

const length = 355;
/** From when on the own van does what it should. */
const startsAt = 46;
/** Then nobody looks out, until they are rammed. */
const sleepsFrom = 108;
const truckFrom = 218;
const never = 900;

const plans: readonly Plan[] = (
  [
    ["CAR", -2.4, 6, never],
    ["CAR", 2.6, 6, never],
    ["CAR", -0.6, 62, never],
    ["CAR", -2.2, 116, 160],
    ["CAR", 2.8, 150, never],
    ["TRUCK", -0.4, truckFrom, never],
  ] as const
).map(([kind, x, entersAt, warnsAt], id) => ({
  id,
  kind,
  x,
  entersAt,
  warnsAt,
}));

export const getawayDemo: Demo = {
  start(figureCount, own) {
    // Everything happens behind the own van, so the right one gets it mirrored.
    const side = own >= figureCount / 2 ? -1 : 1;
    const rules = createGetawayRules(
      { figureCount, random: () => 0 },
      plans.map((plan) => ({ ...plan, x: side * plan.x })),
    );
    const { road } = rules;
    const details = rules.details as GetawayDetails;
    const star = own >= 0 ? own : (details.crews[0]?.[1] ?? 0);
    const { team } = findJob(details, star);
    let wasRammed = false;

    /** In front of whoever is closest, or in the way of whoever attacks. */
    function steerTo(
      van: Pawn,
      chasers: readonly Chaser[],
      isAsleep: boolean,
    ): number {
      const [next] = chasers
        .filter(({ isWarning, z }) => z > 3 && isWarning === isAsleep)
        .toSorted(
          (one, two) => Math.abs(one.x - van.x) - Math.abs(two.x - van.x),
        );
      const missing = (next?.x ?? van.x) - van.x - van.velocityX * 0.1;
      return Math.abs(missing) < 0.3 ? 0 : Math.sign(missing);
    }

    return {
      rules,
      star,
      length,
      captions: [
        { from: 0, text: "Der Zoll ist direkt hinter euch" },
        { from: startsAt, text: "Vor ein Auto fahren und Fass werfen" },
        { from: sleepsFrom + 8, text: "Blinkt es wild, rammt es euch gleich" },
        { from: truckFrom + 8, text: "Der Laster braucht drei und zählt fünf" },
      ],
      steer(pawns, step) {
        const chasers = road.readChasers(pawns, step);
        const isRammed = (road.vanOf(pawns, team)?.staggerSteps ?? 0) > 0;
        wasRammed ||= isRammed && step > sleepsFrom;
        const isAsleep = step > sleepsFrom && !wasRammed;
        return pawns.map((pawn, position) => {
          const { team: ownTeam, job } = findJob(details, position);
          const van = road.vanOf(pawns, ownTeam);
          if (!van || step < startsAt) return idle;
          const isAligned = chasers.some(
            ({ x, z }) => Math.abs(x - pawn.x) < 0.7 && z > 4 && z < 9,
          );
          if (ownTeam !== team) {
            // The others have their own cars, and take their time.
            const x = Math.sign(Math.round(2 * Math.sin(step / 7)));
            const isDue = step % 40 === 12 && isAligned;
            return job === "DRIVER" ? { ...idle, x } : { ...idle, jump: isDue };
          }
          if (job === "DRIVER") {
            return { ...idle, x: steerTo(van, chasers, isAsleep) };
          }
          const isReady = pawn.shoveCoolDownSteps === 0 && step % 2 === 0;
          return { ...idle, jump: isReady && isAligned && !isAsleep };
        });
      },
    };
  },
};
