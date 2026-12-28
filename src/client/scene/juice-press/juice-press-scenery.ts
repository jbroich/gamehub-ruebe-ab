import { type Bone, Group, Vector3 } from "three";
import {
  countPresses,
  createJuicePressPawns,
  findGoal,
  findHalfWidth,
  findHoles,
  findPressBelow,
  findPressX,
  isOperator,
  juicePress,
  type JuicePressDetails,
  readFlatSteps,
  readPress,
} from "../../../shared/minigames/juice-press.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Figure } from "../figures/figure.ts";
import { followPawn } from "../figures/follow-pawn.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing, type Thing } from "../ink/parts.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { buildTank, Juice } from "./juice.ts";
import {
  findOpening,
  findPlateY,
  plateThickness,
  plateY,
  tallest,
} from "./measures.ts";
import { HolePlate } from "./plate.ts";
import { buildPressHall } from "./press-hall.ts";

export const fieldOfView = 32;

/** Below the plates, all the way to the back, and the glass on the right. */
export function createGameShot(figureCount: number): Shot {
  return countPresses(figureCount) > 1
    ? { position: [0, 8.2, 18.4], target: [0, 1.3, -0.2] }
    : { position: [0, 6.8, 14.1], target: [0, 1.25, -0.3] };
}

/** The same, next to the explanation. */
export function createIntroShot(figureCount: number): Shot {
  return countPresses(figureCount) > 1
    ? { position: [-6.1, 12.2, 29], target: [-6.1, 1.6, -0.4] }
    : { position: [-4.1, 8.6, 19.7], target: [-4.1, 1.6, -0.4] };
}

const turnToCamera = 0.5;
/** As flat as a coaster, and a bit wider for that. */
const flatness = { height: 0.07, width: 1.3 } as const;
/** How long somebody needs to pop up again. */
const popSteps = 8;
const stainSeconds = 3.2;
const topY = 6;

/** Saftpresse: a plate with holes, and more vegetables than holes. */
export function buildJuicePressScenery(
  readDetails: () => JuicePressDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails);
}

function createScenery(
  workshop: Workshop,
  readDetails: () => JuicePressDetails,
): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const figureCount = cast.length;
  const goal = findGoal(figureCount);
  const halfWidth = findHalfWidth(figureCount);
  const hall = new Group();
  buildPressHall(hall, figureCount);
  buildTank(hall, figureCount);
  const pieces = new Pieces();
  const juice = new Juice(pieces, cast);
  const presses = Array.from(
    { length: countPresses(figureCount) },
    (_, press) => {
      const x = findPressX(press, figureCount);
      buildDesk(hall, press, figureCount);
      return {
        x,
        plate: new HolePlate(workshop, x, halfWidth),
        piston: pieces.add(buildPiston),
        edge: pieces.add((edge) => buildEdge(edge, halfWidth)),
        wasDown: false,
      };
    },
  );
  pieces.bake(baker, materials);
  const gameShot = createGameShot(figureCount);
  const introShot = createIntroShot(figureCount);
  /** Where everybody was hit last, and how many seconds ago. */
  const hits = cast.map(() => ({ age: Infinity, x: 0, z: 0, wasFlat: false }));
  /** The size of everybody before anything flattens them. */
  const sizes = new WeakMap<Figure, number>();

  /** How high the plate is above somebody, wherever they stand. */
  function findPlateAbove({ x }: Pawn, { pawns, step }: Moment): number {
    const operator = pawns[findPressBelow(x, figureCount)];
    return operator ? findPlateY(readPress(operator), step) : plateY.up;
  }

  function placePiston(piston: Bone, x: number, y: number): void {
    const from = y + plateThickness;
    piston.position.set(x, from, 0);
    piston.scale.set(1, Math.max(0.01, topY - from), 1);
  }

  return {
    objects: [
      materials.createGroup(baker.bake(hall)),
      pieces.object,
      ...presses.map(({ plate }) => plate.object),
    ],
    framing: {
      center: new Vector3(0, 2, -0.5),
      extent: 11.5,
      lineScale: 1,
    },
    turnToCamera,

    performFor(position, { phase, winners }) {
      if (phase === "RANKING") {
        const action = winners.includes(position) ? "CHEER" : "SULK";
        return { action, heading: 0 };
      }
      return isOperator(position, figureCount)
        ? { action: "REACH", heading: 0 }
        : undefined;
    },

    /** Whoever was hit is flat for a while, and then pops up again. */
    direct(figure, position, moment) {
      const size = sizes.get(figure) ?? figure.object.scale.x;
      sizes.set(figure, size);
      figure.object.scale.setScalar(size);
      const pawn = moment.pawns[position];
      const flatSteps = pawn ? readFlatSteps(pawn) : 0;
      if (!pawn || moment.phase !== "PLAYING" || flatSteps === 0) return false;
      const left = (juicePress.flatSteps - flatSteps) / popSteps;
      const share = Math.min(1, Math.max(0, 1 - left));
      // The steel presses them down, and never goes through them.
      const pressed =
        flatSteps < 8 ? Math.min(1, findPlateAbove(pawn, moment) / tallest) : 0;
      // A bit too far at first, like everything that pops up.
      const rise = share + 0.35 * Math.sin(share * Math.PI) * share;
      const { height, width } = flatness;
      const wide = width + (1 - width) * share;
      figure.object.scale.set(
        size * wide,
        size * Math.max(pressed, height + (1 - height) * rise),
        size * wide,
      );
      followPawn(figure, pawn, turnToCamera, "SHOCK", 0.12);
      figure.heading = 0;
      return true;
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winners stand on the right.
      const isOperated = winners.includes(0);
      const x = isOperated ? (pawns[0]?.x ?? 0) : 0;
      return isOperated
        ? { position: [x - 1.4, 2.6, 9], target: [x - 2.1, 1.2, 1], pace: 2.8 }
        : { position: [-2.6, 4.6, 11.8], target: [-2.6, 1.4, 0], pace: 2.8 };
    },

    advance(moment, seconds) {
      const { pawns, step, phase } = moment;
      const { plates, juice: known } = readDetails();
      const holes = presses.map((_, press) => findHoles(pawns, plates, press));
      presses.forEach((one, press) => {
        const operator = pawns[press];
        if (!operator) return;
        const state = readPress(operator);
        const y = findPlateY(state, step);
        const opening = findOpening(state, step);
        one.plate.show(holes[press] ?? [], y, opening);
        // Without any plate left, only the piston comes back up.
        one.plate.object.visible = (holes[press]?.length ?? 0) > 0;
        one.edge.position.set(one.x, y + plateThickness / 2, 0);
        one.edge.scale.setScalar(one.plate.object.visible ? 1 : 0);
        placePiston(one.piston, one.x, y);
        const isDown = y < plateY.down + 0.02 && phase === "PLAYING";
        if (isDown && !one.wasDown) camera.shake(0.07);
        one.wasDown = isDown;
      });
      hits.forEach((hit, position) => {
        const pawn = pawns[position];
        if (!pawn) return;
        hit.age += seconds;
        const isFlat = readFlatSteps(pawn) > 0;
        if (isFlat && !hit.wasFlat) {
          Object.assign(hit, { age: 0, x: pawn.x, z: pawn.z });
          juice.splash(position, pawn);
        }
        hit.wasFlat = isFlat;
      });
      const stains = hits.map(({ age, x, z }) => ({
        x,
        z,
        share: 1 - age / stainSeconds,
      }));
      juice.show(moment, holes, known, goal, stains, seconds);
    },
  };
}

function buildPiston(piston: Thing): void {
  const rod = createCylinder(0.24, 0.24, 1, 20);
  addPart(piston, rod, cel("#c3cdd2"), [0, 0.5, 0]);
}

/** Stripes on the front, so that everybody sees it coming. */
function buildEdge(edge: Thing, halfWidth: number): void {
  const [width, height] = [2 * halfWidth, plateThickness * 0.62];
  const drawing = createHazardStripes(width, height, Math.round(width * 2.4));
  const strip = createPanel(width, height);
  const paint = cel("#ffffff", { drawing });
  addPart(edge, strip, paint, [0, 0, juicePress.halfDepth + 0.012]);
}

/** Where an operator pulls the levers. */
function buildDesk(hall: Group, press: number, figureCount: number): void {
  const { x: operatorX = 0, z = 0 } =
    createJuicePressPawns(figureCount)[press] ?? {};
  // The floor of the hall is a bit lower than the basin.
  const step = createBox(1.7, 0.1, 1.75, 0.02);
  const place = [operatorX, -0.05, z + 0.25] as const;
  addPart(addThing(hall), step, cel(palette.oldWood), place);
  const desk = addThing(hall, [operatorX, 0, z + 0.72]);
  const body = createBox(1.3, 0.38, 0.46, 0.05);
  addPart(desk, body, cel("#2f6f8a"), [0, 0.19, 0]);
  for (const [x, color] of [
    [-0.5, "#e8321e"],
    [0.5, palette.acid],
  ] as const) {
    const rod = createCylinder(0.03, 0.03, 0.3, 8);
    addPart(desk, rod, cel(palette.iron), [x, 0.48, 0]);
    addPart(desk, createBall(0.09, 12, 8), cel(color), [x, 0.65, 0]);
  }
}
