import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  slotCount,
  stackSizes,
} from "../../../shared/minigames/barrel-stack.ts";
import {
  handOf,
  pullLock,
  sideOf,
  wobblyStack as rules,
  type Course,
} from "../../../shared/minigames/wobbly-stack.ts";
import type { Pawn } from "../../../shared/movement.ts";
import {
  findArrival,
  findCurrentRisk,
  findDownfall,
  findGrip,
  findPull,
  findReturn,
  riskColors,
  secondsSince,
  viewStack,
  type Downfall,
  type Risk,
  type StackView,
} from "../../minigames/wobbly-stack/stack-view.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Fall } from "../../minigames/toppling.ts";
import type { Performance } from "../figures/follow-pawn.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { createRandom } from "../shapes/random.ts";
import { Boards } from "./boards.ts";
import { buildCellar } from "./cellar.ts";
import {
  buildBarrel,
  buildBoard,
  buildCollar,
  buildEgg,
  buildHalfBoard,
  buildRope,
  buildSplash,
  buildTray,
  eggCount,
  findNest,
} from "./goods.ts";
import { pulledZ } from "./measures.ts";
import { Spill, type Bulk } from "./spill.ts";

export const fieldOfView = 30;
/** The whole stack, and both figures next to it. */
export const gameShot: Shot = {
  position: [0, 2.7, 11.3],
  target: [0, 2.02, 0],
};
/** The explanation covers the upper left, so everything moves to the right. */
export const introShot: Shot = {
  position: [-1.8, 1.5, 11.4],
  target: [-1.3, 2.08, 0],
};

const { barrel, board, tray } = stackSizes;
const bulks = {
  barrel: {
    halfWidth: barrel.radius,
    halfHeight: barrel.height / 2,
    restsOnSide: true,
  },
  board: {
    halfWidth: board.halfWidth,
    halfHeight: board.height / 2,
    restsOnSide: false,
  },
  half: {
    halfWidth: board.halfWidth / 2,
    halfHeight: board.height / 2,
    restsOnSide: false,
  },
  tray: {
    halfWidth: tray.halfWidth,
    halfHeight: 0.05,
    restsOnSide: false,
  },
} as const satisfies Record<string, Bulk>;

const risks = ["HOLDS", "CLOSE", "FALLS"] as const;
/** How far behind the stack new barrels come from, in meters. */
const returnDistance = 3.2;
/** In front of the chest of whoever holds the rope. */
const gripZ = 0.5;
/** From when a barrel is pulled until whoever did it stands still again. */
const staggerSteps = 12;
/** Behind the arms, until the last barrel lies on the floor. */
const coverSteps = 24;

/** Wackelstapel: a stack of barrels in the vaults below the market. */
export function buildWobblyStackScenery(course: Course): BuildScenery {
  return (workshop) => createScenery(workshop, course);
}

function createScenery(workshop: Workshop, course: Course): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const cellar = new Group();
  buildCellar(cellar);
  const pieces = new Pieces();
  const barrels = Array.from({ length: slotCount }, () =>
    pieces.add(buildBarrel),
  );
  const wholeBoards = Array.from({ length: 4 }, () => pieces.add(buildBoard));
  const halfBoards = [0, 1].map(() => pieces.add(buildHalfBoard));
  const trayJoint = pieces.add(buildTray);
  const eggs = Array.from({ length: eggCount }, () => pieces.add(buildEgg));
  const splashes = eggs.map(() => pieces.add(buildSplash));
  /** The barrel somebody points at wears the color of its risk. */
  const collars = risks.map((risk) => ({
    risk,
    joint: pieces.add((piece) => buildCollar(piece, riskColors[risk])),
  }));
  const ropes = cast.map(() => pieces.add(buildRope));
  const boards = new Boards(workshop);
  pieces.bake(baker, materials);

  const spill = new Spill(() => camera.shake(0.035));
  const random = createRandom(99);
  /** The barrel that was pulled last, and those that already fly. */
  let thrownAt = -1;
  let shownDownfall: Downfall | undefined;
  let eggsFlyFor = -1;
  /** While a barrel is on its way out, its last color stays. */
  let shownRisk: Risk = "HOLDS";

  function showStanding(view: StackView, moment: Moment): void {
    const { situation } = view;
    const pull = findPull(situation, moment.pawns, moment.step);
    // The next stack comes in one piece, or its boards would hang in the air.
    const arrival = findArrival(situation, moment.step);
    const stackZ = -returnDistance * (1 - arrival) ** 2;
    boards.show(arrival > 0 ? view.boards : []);
    boards.object.position.z = stackZ;
    for (const { slot, seat } of view.barrels) {
      const joint = barrels[slot];
      if (!joint) continue;
      const share = pull?.slot === slot ? pull.share : 0;
      const isIn = findReturn(situation, slot, moment.step);
      const z = pulledZ * share * share - returnDistance * (1 - isIn) ** 2;
      joint.position.set(seat.x, seat.y, z);
      joint.rotation.set(-0.35 * share, 0, -seat.angle);
      joint.scale.setScalar(isIn > 0 ? 1 : 0);
    }
    if (!view.tray) return;
    if (arrival === 0) {
      for (const joint of [trayJoint, ...eggs]) hidePiece(joint);
      return;
    }
    const { x, y, angle } = view.tray;
    trayJoint.position.set(x, y, stackZ);
    trayJoint.rotation.set(0, 0, -angle);
    trayJoint.scale.setScalar(1);
    eggs.forEach((egg, index) => {
      const [nestX, nestZ] = findNest(index);
      egg.position.set(nestX, 0.17, nestZ);
      egg.position.applyEuler(trayJoint.rotation).add(trayJoint.position);
      egg.rotation.set(0, 0, -angle);
      egg.scale.setScalar(1);
    });
  }

  /** The rope to the barrel somebody points at. */
  function showHands(view: StackView, moment: Moment): void {
    const { situation } = view;
    const pull = findPull(situation, moment.pawns, moment.step);
    const isPlaying =
      moment.phase === "PLAYING" || moment.phase === "COUNTDOWN";
    const isChoosing = situation.phase === "CHOOSING" || pull !== undefined;
    const risk = findCurrentRisk(course, moment);
    if (risk) shownRisk = risk;
    for (const { joint } of collars) hidePiece(joint);
    const collar = collars.find((one) => one.risk === shownRisk)?.joint;
    for (const position of cast.keys()) {
      const rope = ropes[position];
      if (!collar || !rope) continue;
      const pawn = moment.pawns[position];
      const isActive = isPlaying && isChoosing && situation.turn === position;
      const slot = pull?.slot ?? (pawn && handOf(pawn, position).slot);
      const target = slot === undefined ? undefined : barrels[slot];
      if (!isActive || !target) {
        hidePiece(rope);
        continue;
      }
      collar.position.copy(target.position);
      collar.rotation.copy(target.rotation);
      // It beats like a heart, so that nobody looks for it.
      const pace = shownRisk === "FALLS" ? 0.9 : 0.35;
      const beat = pull ? 0 : Math.max(0, Math.sin(moment.step * pace));
      collar.scale.setScalar(1 + 0.05 * beat);
      const { x, y } = findGrip(position);
      stretchRope(rope, x, y, target);
    }
  }

  const from = new Vector3();
  const way = new Vector3();
  const up = new Vector3(0, 1, 0);
  function stretchRope(rope: Bone, x: number, y: number, target: Bone): void {
    from.set(x, y, gripZ);
    way.set(0, barrel.height / 2, barrel.radius + 0.1);
    way.applyEuler(target.rotation).add(target.position).sub(from);
    rope.position.copy(from);
    rope.scale.set(1, way.length(), 1);
    rope.quaternion.setFromUnitVectors(up, way.normalize());
  }

  /** What was pulled out falls down in front and rolls away. */
  function throwPulled(moment: Moment): void {
    const { pulled, phase } = course.at(Math.floor(moment.step));
    const isOut = phase !== "PULLING" && pulled !== undefined;
    const latest = course.pulls.findLast(
      ({ step }) => step + rules.pullSteps <= moment.step,
    );
    if (!isOut || !latest || latest.step === thrownAt) return;
    thrownAt = latest.step;
    const joint = barrels[latest.slot];
    const age = secondsSince(moment.step, latest.step + rules.pullSteps);
    if (!joint) return;
    if (age > 1.5) return hidePiece(joint);
    const { x, y } = joint.position;
    const side = sideOf(pulled.by);
    const fall: Fall = {
      flightAt: (seconds) => seconds,
      placeAt: (seconds) => ({
        x: x + side * 1.3 * seconds,
        y: y + 0.9 * seconds - 8.5 * seconds ** 2,
        angle: side * 2.6 * seconds,
      }),
    };
    const place = { z: pulledZ, speedZ: 9, seconds: age };
    spill.add(joint, bulks.barrel, fall, place);
  }

  function dropEverything(downfall: Downfall, seconds: number): void {
    if (downfall === shownDownfall) return;
    shownDownfall = downfall;
    camera.shake(0.12);
    const { between } = random;
    for (const { slot, fall } of downfall.barrels) {
      const joint = barrels[slot];
      const options = { z: 0, speedZ: between(0.9, 3.4), seconds };
      if (joint) spill.add(joint, bulks.barrel, fall, options);
    }
    downfall.boards.forEach(({ fall }, index) => {
      const joint = wholeBoards[index];
      const options = { z: 0, speedZ: between(0.3, 1.6), seconds };
      if (joint) spill.add(joint, bulks.board, fall, options);
    });
    downfall.halves?.forEach((fall, index) => {
      const joint = halfBoards[index];
      const options = { z: 0, speedZ: between(0.2, 0.9), seconds };
      if (joint) spill.add(joint, bulks.half, fall, options);
    });
    const options = { z: 0, speedZ: 1.8, seconds };
    spill.add(trayJoint, bulks.tray, downfall.tray, options);
    eggsFlyFor = seconds;
    eggs.forEach((egg, index) => {
      eggFlights[index]?.from.copy(egg.position);
    });
  }

  /** Every egg looks for the feet of whoever has lost. */
  const eggFlights = eggs.map(() => ({
    from: new Vector3(),
    x: random.between(-1, 0.75),
    z: random.between(0.5, 2.1),
    height: random.between(0.6, 1.9),
    seconds: random.between(0.75, 1.15),
  }));
  function throwEggs(loser: Pawn | undefined, seconds: number): void {
    if (eggsFlyFor < 0) return;
    eggsFlyFor += seconds;
    eggFlights.forEach((flight, index) => {
      const [egg, splash] = [eggs[index], splashes[index]];
      if (!egg || !splash) return;
      const share = eggsFlyFor / flight.seconds;
      const goalX = (loser?.x ?? 0) + flight.x;
      if (share >= 1) {
        hidePiece(egg);
        splash.position.set(goalX, 0.002 * index, flight.z);
        splash.rotation.y = index * 1.7;
        const grown = Math.min(1, (share - 1) * 9);
        splash.scale.set(grown, 1, grown);
        return;
      }
      const { from, height } = flight;
      egg.position.set(
        MathUtils.lerp(from.x, goalX, share),
        MathUtils.lerp(from.y, 0.1, share * share) +
          height * 4 * share * (1 - share) * 0.5,
        MathUtils.lerp(from.z, flight.z, share),
      );
      egg.rotation.set(share * 9, 0, share * 11);
    });
  }

  for (const joint of [...barrels, ...wholeBoards, ...halfBoards]) {
    hidePiece(joint);
  }
  for (const joint of splashes) hidePiece(joint);

  return {
    objects: [
      materials.createGroup(baker.bake(cellar)),
      pieces.object,
      boards.object,
    ],
    framing: { center: new Vector3(0, 1.8, 0), extent: 8.5, lineScale: 1.1 },
    turnToCamera: 0.75,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [pawn.x - 0.9, 1.9, pawn.z + 7.6],
        target: [pawn.x - 1.15, 1.35, pawn.z],
        pace: 2.6,
      };
    },

    advance(moment, seconds) {
      const view = viewStack(course, moment.step);
      // Whatever lies around is needed again.
      if (view.situation.phase === "REFILLING") {
        spill.clear();
        for (const splash of splashes) hidePiece(splash);
      }
      showStanding(view, moment);
      throwPulled(moment);
      const { situation } = view;
      const downfall = findDownfall(situation);
      if (downfall) {
        dropEverything(downfall, secondsSince(moment.step, situation.since));
        throwEggs(moment.pawns[situation.pulled?.by ?? 0], seconds);
      }
      spill.advance(seconds);
      showHands(view, moment);
    },

    performFor: (position, moment) =>
      choosePerformance(course, position, moment),
  };
}

/** Whoever has the turn holds the rope, and stumbles once the barrel gives in. */
function choosePerformance(
  course: Course,
  position: number,
  { step, pawns, phase }: Moment,
): Performance | undefined {
  if (phase !== "PLAYING") return undefined;
  const { phase: act, since, turn, pulled } = course.at(Math.floor(step));
  const elapsed = step - since;
  if (act === "FALLEN") {
    if (elapsed < coverSteps) {
      return { action: "DUCK", seconds: secondsSince(step, since) };
    }
    return { action: pulled?.by === position ? "SULK" : "CHEER" };
  }
  if (turn !== position) return undefined;
  const pawn = pawns[position];
  const isAhead = act === "CHOOSING" && (pawn?.staggerSteps ?? 0) > 0;
  const pulledFor = isAhead
    ? pullLock - (pawn?.staggerSteps ?? 0)
    : act === "PULLING"
      ? elapsed
      : act === "BREATHING"
        ? elapsed + rules.pullSteps
        : Infinity;
  if (act === "CHOOSING" && !isAhead) return { action: "BRACE" };
  if (pulledFor >= staggerSteps) return undefined;
  return { action: "STAGGER", seconds: secondsSince(pulledFor, 0) };
}
