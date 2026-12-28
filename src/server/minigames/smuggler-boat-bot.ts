import {
  bowLength,
  findBench,
  smugglerBoat,
  type BoatState,
  type Canal,
} from "../../shared/minigames/smuggler-boat.ts";
import { idle, type Pawn } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How far it looks ahead, in meters. */
  readonly sight: number;
  /** So often it thinks again about where to go. */
  readonly pause: number;
  /** It lets go or begins up to this much too late. */
  readonly delay: number;
  /** How far it ends beside where it wanted to go, in meters. */
  readonly sloppiness: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { sight: 12, pause: 18, delay: 5, sloppiness: 0.6 },
  AVERAGE: { sight: 14, pause: 14, delay: 3, sloppiness: 0.5 },
  STRONG: { sight: 16, pause: 10, delay: 2, sloppiness: 0.35 },
};

/** Where a boat can imagine to go. */
const lanes = Array.from({ length: 9 }, (_, index) => (index - 4) * 1.1);
const boatWidth = 1.15;
/** So long it waits for the partner before it goes on alone. */
const longestWait = 26;

/** Rows or steers with nothing but the keys a player has. */
export function createSmugglerBoatBot(
  canal: Canal,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { team, bench } = findBench(canal.details, position);
  const weakness = weaknesses[strength];
  const hasHelm = canal.details.crews[team]?.length === 3;
  let goalZ = 0;
  let thinksAgainAt = 0;
  let isPulling = false;
  /** When it does what it already knows it should. */
  let actsAt = Infinity;
  let waitedSteps = 0;

  /** How much the bow should turn towards the camera, from -1 to 1. */
  function findTurn(boat: Pawn): number {
    const missing = goalZ - boat.z;
    const wanted = Math.min(0.55, Math.max(-0.55, missing * 0.32));
    const error = wanted - boat.facingZ;
    return Math.min(1, Math.max(-1, error * 3.2));
  }

  function chooseLane(boat: Pawn, step: number, other: Pawn): void {
    const { barge, crashSpeed, wake } = smugglerBoat;
    const pace = Math.max(crashSpeed, boat.velocityX);
    const rate = (z: number) => {
      let cost = 0.35 * Math.abs(z - boat.z) + 0.08 * Math.abs(z);
      for (const hazard of canal.hazardsAt(step)) {
        const way = hazard.x - hazard.halfWidth - boat.x - bowLength;
        const isBehind = hazard.x + hazard.halfWidth < boat.x - bowLength;
        if (isBehind || way > weakness.sight) continue;
        const distance = Math.abs(hazard.z - z) - hazard.halfDepth;
        // What it cannot get around in time is no way at all.
        const reach = hazard.kind === "BARGE" ? barge.speed : 0;
        const seconds = Math.max(0, way) / (pace + reach);
        if (distance < boatWidth) cost += 12 - seconds;
      }
      const gap = other.x - boat.x - 2 * bowLength;
      const isInWake = Math.abs(other.z - z) < wake.halfWidth * 0.8;
      if (gap > 1.5 && gap < wake.to && isInWake) cost -= 1.2;
      const isNextTo = Math.abs(other.x - boat.x) < 4;
      if (isNextTo && Math.abs(other.z - z) < 1.8) cost += 1.5;
      return cost;
    };
    const best = lanes.reduce((one, lane) =>
      rate(lane) < rate(one) ? lane : one,
    );
    goalZ = best + weakness.sloppiness * (2 * random() - 1);
  }

  return (pawns, step) => {
    const [lead = 0] = canal.details.crews[team] ?? [];
    const [otherLead = 0] = canal.details.crews[1 - team] ?? [];
    const [boat, other] = [pawns[lead], pawns[otherLead]];
    if (!boat || !other) return idle;
    if (step >= thinksAgainAt) {
      const { pause } = weakness;
      thinksAgainAt = step + drawInteger(random, pause - 5, pause + 5);
      chooseLane(boat, step, other);
    }
    const turn = findTurn(boat);
    if (bench === "STERN") {
      return { ...idle, z: Math.abs(turn) < 0.2 ? 0 : Math.sign(turn) };
    }
    const state = canal.readBoat(pawns, team);
    if (state.daze > 0) {
      isPulling = false;
      return idle;
    }
    const wish = findWish(state, hasHelm ? turn * 0.4 : turn);
    if (wish === isPulling) actsAt = Infinity;
    else if (actsAt === Infinity) {
      actsAt = step + drawInteger(random, 0, weakness.delay);
    }
    if (step >= actsAt) {
      isPulling = wish;
      actsAt = Infinity;
      waitedSteps = 0;
    }
    return { ...idle, jump: isPulling };
  };

  /** Whether the own oar belongs into the water now. */
  function findWish({ oars, pulls }: BoatState, turn: number): boolean {
    const side = bench === "LEFT" ? 0 : 1;
    const [own, partner] = [oars[side] ?? -1, oars[1 - side] ?? -1];
    // The left oar turns the boat towards the camera, the right one away.
    const help = side === 0 ? turn : -turn;
    // Whoever would only make it worse makes a shorter stroke, or none.
    const longest = 0.8 + Math.min(0, help) * 1.7;
    if (isPulling) return own < longest;
    if (longest < -0.55) return false;
    // Nobody waits for a partner who only gets in the way right now.
    if (help > 0.5 && own < -0.8) return true;
    waitedSteps++;
    const isReady = own < -0.8;
    // Either both begin now, or it still catches up with the other one.
    const isPartnerReady = partner < (pulls[1 - side] ? -0.35 : -0.75);
    return isReady && (isPartnerReady || waitedSteps > longestWait);
  }
}
