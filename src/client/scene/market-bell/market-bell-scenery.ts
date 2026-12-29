import { Group, Vector3 } from "three";
import {
  countPoints,
  marketBell,
  type MarketBellDetails,
  type MarketBellEvent,
  type Signal,
} from "../../../shared/minigames/market-bell.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { performRoundEnd } from "../minigame/round-end.ts";
import { Bulbs } from "./bulbs.ts";
import { Instruments, signalSeconds } from "./signals.ts";
import { buildSquare } from "./square.ts";

export const fieldOfView = 34;

/** Both from head to toe, and above them everything that makes noise. */
export const gameShot: Shot = {
  position: [0, 2, 7.5],
  target: [0, 1.92, 0],
};
/** The explanation covers the left side, so everything else is on the right. */
const introShot: Shot = {
  position: [-1.75, 1.8, 8.3],
  target: [-1.6, 1.9, 0],
};

/** While it is explained, everybody hears once what counts and what does not. */
const demonstration: readonly { signal: Signal; at: number }[] = [
  { signal: "BELL", at: 0.5 },
  { signal: "PAN", at: 2.4 },
  { signal: "HORN", at: 3.3 },
];
const demonstrationSeconds = 4.4;

/** Marktglocke: a bell in the middle of the night, and two who wait for it. */
export function buildMarketBellScenery(
  readDetails: () => MarketBellDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails);
}

function createScenery(
  { baker, materials, camera }: Workshop,
  readDetails: () => MarketBellDetails,
): Scenery {
  const square = new Group();
  buildSquare(square);
  const pieces = new Pieces();
  const instruments = new Instruments(pieces);
  const bulbs = new Bulbs(pieces);
  pieces.bake(baker, materials);
  let time = 0;
  /** The step of the last blow that everybody has felt. */
  let shakenIn = 0;

  return {
    objects: [materials.createGroup(baker.bake(square)), pieces.object],
    framing: { center: new Vector3(0, 1.4, -1.6), extent: 8.5, lineScale: 1.1 },
    turnToCamera: 0.6,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const winner = pawns[winners[0] ?? -1];
      if (phase !== "RANKING" || !winner) return { ...gameShot, pace: 3 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [winner.x - 0.2, 1.7, winner.z + 6.2],
        target: [winner.x - 0.95, 1.25, winner.z],
        pace: 3.2,
      };
    },

    performFor(position, { phase, seenStep }) {
      if (phase !== "PLAYING") return undefined;
      const latest = readDetails().log.findLast(({ step }) => step <= seenStep);
      if (!latest || !("reason" in latest)) return undefined;
      const steps = seenStep - latest.step;
      return performRoundEnd(position, {
        winner: "winner" in latest ? latest.winner : undefined,
        secondsPast: steps / stepsPerSecond,
        secondsLeft: (marketBell.breakLength - steps) / stepsPerSecond,
      });
    },

    advance({ phase, seenStep }, seconds, isCalm) {
      time += seconds;
      const { log } = readDetails();
      const signal =
        phase === "EXPLAINING"
          ? findDemonstration(time)
          : findSignal(log, seenStep);
      instruments.show(signal, time, isCalm);
      bulbs.show(countPoints(log, seenStep), seconds);
      const blow = findBlow(log, seenStep);
      if (blow && blow.step > shakenIn) camera.shake(0.08);
      shakenIn = blow?.step ?? 0;
    },
  };
}

/** What everybody hears right now, unless the round is already over. */
function findSignal(log: readonly MarketBellEvent[], seenStep: number) {
  const latest = log.findLast(({ step }) => step <= seenStep);
  if (!latest) return undefined;
  if ("signal" in latest) {
    const seconds = (seenStep - latest.step) / stepsPerSecond;
    return { kind: latest.signal, seconds };
  }
  // A bell does not stop just because somebody has struck.
  const bell = log.findLast(
    (event) => "signal" in event && event.step <= latest.step,
  );
  if (!bell || !("signal" in bell) || bell.signal !== "BELL") return undefined;
  const seconds = (seenStep - bell.step) / stepsPerSecond;
  return { kind: bell.signal, seconds };
}

function findDemonstration(time: number) {
  const now = time % demonstrationSeconds;
  const latest = demonstration.findLast(({ at }) => at <= now);
  if (!latest) return undefined;
  const seconds = now - latest.at;
  return seconds < signalSeconds[latest.signal]
    ? { kind: latest.signal, seconds }
    : undefined;
}

/** The last time somebody was hit, or both of them. */
function findBlow(log: readonly MarketBellEvent[], seenStep: number) {
  return log.findLast(
    (event) =>
      "reason" in event && event.reason !== "ASLEEP" && event.step <= seenStep,
  );
}
