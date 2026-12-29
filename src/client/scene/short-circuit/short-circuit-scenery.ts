import { Group, Vector3 } from "three";
import {
  findPlate,
  shortCircuit,
} from "../../../shared/minigames/short-circuit.ts";
import { hasFallen } from "../../../shared/movement.ts";
import type { Floor } from "../../minigames/short-circuit/floor.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Barriers, openShareAt } from "./barrier.ts";
import { Machine } from "./machine.ts";
import { addPlates, LivePlates } from "./plates.ts";
import { buildRoom } from "./room.ts";
import { Shocks } from "./shocks.ts";

export const fieldOfView = 36;

/** From high enough that nobody hides a plate for long. */
export const gameShot: Shot = {
  position: [0, 8, 11],
  target: [0, 0.2, -0.55],
};
/** The explanation covers the left side, so the gang stands on the right. */
const introShot: Shot = {
  position: [-10.5, 3.1, 7.5],
  target: [-6.9, 0.95, -1.5],
};

const everyPlate: ReadonlySet<number> = new Set(
  Array.from(
    { length: shortCircuit.columnCount * shortCircuit.rowCount },
    (_, plate) => plate,
  ),
);
const nothing: ReadonlySet<number> = new Set();
/** After a round, the current runs through everything for so many steps. */
const surgeSteps = 13;

/** Kurzschluss: a cellar full of current and a floor that conducts it. */
export function buildShortCircuitScenery(floor: Floor): BuildScenery {
  return (workshop) => createScenery(workshop, floor);
}

function createScenery(workshop: Workshop, floor: Floor): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const toneOf = emphasizeField(baker);
  const room = new Group();
  buildRoom(room);
  addPlates(room);
  const pieces = new Pieces();
  const plates = new LivePlates(pieces);
  const barriers = new Barriers(room, pieces);
  const machine = new Machine(pieces);
  const effects = new Pieces();
  const shocks = new Shocks(effects, cast);
  pieces.bake(baker, materials);
  effects.bake(baker, materials);
  let isEverythingCalm = false;

  return {
    objects: [
      materials.createGroup(baker.bake(room, { toneOf })),
      pieces.object,
      effects.object,
    ],
    framing: { center: new Vector3(0, 0.5, -0.5), extent: 12, lineScale: 1.05 },
    turnToCamera: 0.65,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [pawn.x - 0.5, 2.9, pawn.z + 6.2],
        target: [pawn.x - 1.5, 1.1, pawn.z - 0.6],
        pace: 2.8,
      };
    },

    performFor: (position, { pawns }) => {
      const pawn = pawns[position];
      return pawn && hasFallen(pawn) ? shocks.performFor(position) : undefined;
    },

    coatFor: (position, { pawns }) => {
      const pawn = pawns[position];
      return pawn && hasFallen(pawn)
        ? shocks.coatFor(position, isEverythingCalm)
        : undefined;
    },

    advance(moment, _, isCalm) {
      isEverythingCalm = isCalm;
      const { step, seenStep, pawns, phase } = moment;
      const { round, isOff } = floor;
      const isRunning = phase === "PLAYING" || phase === "COUNTDOWN";
      const lit = isRunning ? floor.litAt(seenStep) : nothing;
      const isSurging =
        !isOff &&
        seenStep >= round.endsAt &&
        seenStep < round.endsAt + surgeSteps;
      const sparking = new Set(isSurging ? everyPlate : lit);
      pawns.forEach((pawn, position) => {
        const plate = findPlate(pawn);
        if (hasFallen(pawn) && shocks.isHolding(position) && plate) {
          sparking.add(plate);
        }
      });
      plates.show(lit, sparking, seenStep, isCalm);
      barriers.show(openShareAt(round, step, isOff));
      const isOn = lit.size > 0 || isSurging;
      machine.show(round, step, isOn, isOff, isCalm);
    },

    takeOut(exit) {
      if (exit.seconds === 0) camera.shake(0.07);
      shocks.takeOut(exit, isEverythingCalm);
    },
  };
}
