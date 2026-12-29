import { Group, MathUtils, Vector3 } from "three";
import {
  readDial,
  safeCracker,
  type SafeCrackerInterval,
} from "../../../shared/minigames/safe-cracker.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Locks } from "../../minigames/safe-cracker/locks.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { performRoundEnd } from "../minigame/round-end.ts";
import { addSafeBody, type SafeColors, SafeDoor } from "./safe.ts";
import { Alarms, buildVault } from "./vault.ts";

export const fieldOfView = 36;

/** Both doors as large as possible, because everything happens there. */
export const gameShot: Shot = {
  position: [0, 2.4, 8.5],
  target: [0, 1.38, 0],
};
/** The explanation covers the left side. */
const introShot: Shot = {
  position: [-2.35, 2.2, 11],
  target: [-2.25, 1.3, 0],
};

/** They differ in light and dark, not only in color. */
const colors: readonly [SafeColors, SafeColors] = [
  { body: "#8c3a28", door: "#b8513a" },
  { body: "#2a5d58", door: "#5fa394" },
];
/** Shows a dial between two steps. Fast enough that a stop is a stop. */
const dialRate = 45;
const openSeconds = 0.85;
/** After a round, the door is closed again before the next one, in steps. */
const closingSteps = 14;
const closesFrom = safeCracker.breakSteps - closingSteps - 6;
/** In steps. Nothing moves anymore because of something that long ago. */
const longAgo = -1000;

/** Tresorknacker: two safes, two pairs of ears and very little time. */
export function buildSafeCrackerScenery(locks: Locks): BuildScenery {
  return (workshop) => createScenery(workshop, locks);
}

function createScenery(workshop: Workshop, locks: Locks): Scenery {
  const { baker, materials, camera } = workshop;
  const room = new Group();
  buildVault(room);
  const pieces = new Pieces();
  const alarms = new Alarms(room, pieces);
  const doors = colors.map((color, position) => {
    const side = position === 0 ? -1 : 1;
    addSafeBody(room, side, color);
    return new SafeDoor(pieces, side, color);
  });
  pieces.bake(baker, materials);
  const shownDials: (number | undefined)[] = doors.map(() => undefined);
  const knownCounts = doors.map(() => 0);

  return {
    objects: [materials.createGroup(baker.bake(room)), pieces.object],
    framing: { center: new Vector3(0, 1.4, 0), extent: 8, lineScale: 1 },
    turnToCamera: 0.55,

    shotFor({ phase, winners }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      if (phase !== "RANKING" || winner === undefined) {
        return { ...gameShot, pace: 3 };
      }
      // The ranking covers the left side, so the open door is on the right.
      const x = winner === 0 ? -2.5 : 2.5;
      return {
        position: [x - 0.9, 2.3, 7.6],
        target: [x - 1.5, 1.35, 0],
        pace: 3,
      };
    },

    performFor(position, { phase, seenStep }) {
      if (phase === "RANKING") return undefined;
      const interval = locks.findInterval(seenStep);
      if (!interval) return { action: "LISTEN" };
      const { win, isLast, stepsPast } = interval;
      const stepsLeft = isLast ? Infinity : safeCracker.breakSteps - stepsPast;
      return performRoundEnd(position, {
        winner: win.winner,
        secondsPast: stepsPast / stepsPerSecond,
        secondsLeft: stepsLeft / stepsPerSecond,
      });
    },

    advance({ phase, step, seenStep, pawns }, seconds, isCalm) {
      const interval = locks.findInterval(seenStep);
      const isClosing =
        interval !== undefined &&
        !interval.isLast &&
        interval.stepsPast > closesFrom;
      doors.forEach((door, position) => {
        const pawn = pawns[position];
        if (!pawn) return;
        const goal = readDial(pawn);
        const share = 1 - Math.exp(-dialRate * seconds);
        const before = shownDials[position] ?? goal;
        const dial = MathUtils.lerp(before, goal, share);
        shownDials[position] = Math.abs(goal - dial) < 0.01 ? goal : dial;

        const now = position === locks.own ? step : seenStep;
        const openCount = locks.countOf(position);
        if (openCount !== knownCounts[position]) {
          knownCounts[position] = openCount;
          if (seconds > 0) camera.shake(0.03);
        }
        door.show({
          dial,
          tremble: phase === "PLAYING" ? locks.trembleOf(position, goal) : 0,
          hasCaught: locks.hasCaughtAt(position, pawn),
          openCount,
          sinceBolt: Math.max(0, now - (locks.openedAt(position) ?? longAgo)),
          openShare:
            interval?.win.winner === position ? findOpenShare(interval) : 0,
          isClosing,
          step,
          isCalm,
        });
      });
      const isRinging = interval !== undefined && !isClosing;
      const ringing = isRinging ? 1 - interval.win.winner : undefined;
      alarms.show(ringing, step, isCalm);
    },
  };
}

/** From 0 to 1, and back again before the next round begins. */
function findOpenShare({ stepsPast, isLast }: SafeCrackerInterval): number {
  const opened = stepsPast / stepsPerSecond / openSeconds;
  const closed = isLast ? 0 : (stepsPast - closesFrom) / closingSteps;
  return (
    MathUtils.smoothstep(opened, 0, 1) *
    (1 - MathUtils.smoothstep(closed, 0, 1))
  );
}
