import {
  type Crate,
  createForkliftRules,
  type CrateYard,
  findRole,
  forklift,
  type ForkliftDetails,
  sideOf,
} from "../../../shared/minigames/forklift.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import { placeOn } from "../../../shared/vehicle.ts";
import type { Demo } from "../minigame.ts";

const length = 400;
/** From when on they do something, so that everybody has read why. */
const startsAt = { OWN: 30, OTHERS: 64 } as const;
/** The own crew takes one from the middle, and then one of the others. */
const stealsFrom = 178;

export const forkliftDemo: Demo = {
  start(figureCount, own) {
    const rules = createForkliftRules({ figureCount, random: () => 0 });
    const { yard } = rules;
    const details = rules.details as ForkliftDetails;
    const star = Math.max(0, own);
    const { team: ownTeam, role: ownRole } = findRole(details, star);
    const isWalking = ownRole === "CARRIER";

    return {
      rules,
      star,
      length,
      captions: [
        { from: 0, text: "Kisten gehören ins eigene Lager" },
        {
          from: startsAt.OWN + 14,
          text: isWalking
            ? "Lauf dagegen, und du trägst sie"
            : "Davor fahren, dann hoch mit der Gabel",
        },
        {
          from: startsAt.OWN + 60,
          text: isWalking
            ? "Im Lager fliegt sie von selbst ins Regal"
            : "Im Lager runter: Da zählt sie",
        },
        { from: stealsFrom, text: "Geklaut ist doppelt gut: +1 und −1" },
      ],
      steer: (pawns, step) =>
        pawns.map((_, position) => {
          const { team, role } = findRole(details, position);
          const isOwn = team === ownTeam;
          if (step < (isOwn ? startsAt.OWN : startsAt.OTHERS)) return idle;
          const steals = isOwn && step >= stealsFrom - 40;
          const think = { DRIVER: drive, LIFTER: lift, CARRIER: carry }[role];
          return think(yard, team, pawns, steals);
        }),
    };
  },
};

/** What a crew goes for: the closest crate in the middle, or in a store. */
function findCrate(
  yard: CrateYard,
  crates: readonly Crate[],
  team: number,
  me: Pawn,
  steals: boolean,
): Crate | undefined {
  const goal = steals ? 1 - team : undefined;
  return crates
    .filter(({ x }) => yard.findOwner(x) === goal)
    .toSorted(
      (one, other) =>
        Math.abs(one.x - me.x) +
        2 * Math.abs(one.z - me.z) -
        Math.abs(other.x - me.x) -
        2 * Math.abs(other.z - me.z),
    )[0];
}

type Think = (
  yard: CrateYard,
  team: number,
  pawns: readonly Pawn[],
  steals: boolean,
) => Input;

const sign = (value: number, least: number) =>
  Math.abs(value) < least ? 0 : Math.sign(value);

const drive: Think = (yard, team, pawns, steals) => {
  const [driver = -1] = yard.details.crews[team] ?? [];
  const car = pawns[driver];
  const { crates, forks } = yard.readState(pawns);
  if (!car) return idle;
  const side = sideOf(team);
  if (forks[team]?.load !== undefined) {
    const isHome = car.x * side > yard.zoneX + 0.5;
    return { ...idle, x: isHome ? 0 : side };
  }
  const crate = findCrate(yard, crates, team, car, steals);
  if (!crate) return idle;
  const fork = placeOn(car, forklift.fork.ahead);
  if (Math.hypot(crate.x - fork.x, crate.z - fork.z) < 0.6) return idle;
  return { ...idle, x: -side, z: sign(crate.z - car.z, 0.25) };
};

const lift: Think = (yard, team, pawns) => {
  const [driver = -1] = yard.details.crews[team] ?? [];
  const car = pawns[driver];
  const { crates, forks } = yard.readState(pawns);
  if (!car) return idle;
  if (forks[team]?.load !== undefined) {
    return { ...idle, z: yard.findOwner(car.x) === team ? 1 : 0 };
  }
  const fork = placeOn(car, forklift.fork.ahead);
  const isInReach = crates.some(
    ({ x, z }) =>
      yard.findOwner(x) !== team && Math.hypot(x - fork.x, z - fork.z) < 0.7,
  );
  return { ...idle, z: isInReach ? -1 : 0 };
};

const carry: Think = (yard, team, pawns, steals) => {
  const [, , carrier = -1] = yard.details.crews[team] ?? [];
  const me = pawns[carrier];
  const { crates, hands } = yard.readState(pawns);
  if (!me) return idle;
  if (hands[team] !== undefined) return { ...idle, x: sideOf(team) };
  // The forklift takes the ones in front of it, so this one goes to the others.
  const others = crates.filter(({ z }) => z * me.z > 0);
  const crate = findCrate(yard, others, team, me, steals);
  if (!crate) return idle;
  return {
    ...idle,
    x: sign(crate.x - me.x, 0.2),
    z: sign(crate.z - me.z, 0.2),
  };
};
