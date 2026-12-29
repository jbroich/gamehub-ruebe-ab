import { type Bone, Group, Vector3 } from "three";
import {
  potatoCannon as rules,
  type Yard,
} from "../../../shared/minigames/potato-cannon.ts";
import { hasFallen } from "../../../shared/movement.ts";
import {
  findFuse,
  findShownStep,
  showYard,
  type ShownYard,
} from "../../minigames/potato-cannon/shown-yard.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import { buildCrate } from "../minigame/goods.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { Shower } from "../minigame/shower.ts";
import { createBall, createBlock } from "../shapes/geometries.ts";
import { Cannon } from "./cannon.ts";
import { Mash, mashColor } from "./mash.ts";
import { buildPotatoYard } from "./potato-yard.ts";
import { buildRubble, Wall } from "./wall.ts";

export const fieldOfView = 32;

/** From the start on the left to the wall on the right. */
export const gameShot: Shot = {
  position: [0.55, 7.8, 15.5],
  target: [0.55, 0.9, 0],
};
/**
 * The explanation covers the left side. From behind the wall, both sides fit next
 * to it, and the gang looks right into the barrel.
 */
const introShot: Shot = {
  position: [13, 5, 3.6],
  target: [-3, 0.9, 0.78],
};
/** The ranking does the same. Whoever has won, it ends at the wall. */
const finaleShot: Shot = {
  position: [1.6, 3.4, 9.4],
  target: [3.9, 1.3, 0],
};

/** More than that never fly at the same time. */
const mostPotatoes = 10;
const { cover } = rules;
const crateHeight = rules.coverHeights[1];

/** Kartoffelkanone: a yard at sunset, and a wall that has seen better days. */
export function buildPotatoCannonScenery(
  yard: Yard,
  readOwn: () => number,
): BuildScenery {
  return (workshop) => createScenery(workshop, yard, readOwn);
}

function createScenery(
  { baker, materials, camera, cast }: Workshop,
  yard: Yard,
  readOwn: () => number,
): Scenery {
  const toneOf = emphasizeField(baker);
  const ground = new Group();
  buildPotatoYard(ground);
  const pieces = new Pieces();
  const flying = new Pieces();
  const dust = new Shower(flying, {
    shapes: [buildRubble(0.13, "#d9c79a"), buildRubble(0.1, "#8c4a35")],
    count: 40,
    gravity: 12,
    seconds: 1.2,
    lowestY: 0,
  });
  const smoke = new Shower(flying, {
    shapes: [ball(0.2, "#d8d2c0"), ball(0.14, "#b5aea0")],
    count: 22,
    gravity: -1.5,
    seconds: 0.75,
    lowestY: 0,
  });
  const splashes = new Shower(flying, {
    shapes: [
      ball(0.09, mashColor),
      ball(0.13, mashColor),
      ball(0.06, "#d9bf6c"),
    ],
    count: 48,
    gravity: 12,
    seconds: 1,
    lowestY: 0,
  });
  const chips = new Shower(flying, {
    shapes: [board(0.42), board(0.3), board(0.5)],
    count: 36,
    gravity: 13,
    seconds: 1.3,
    lowestY: 0,
  });
  const cannons = Array.from(
    { length: yard.gunnerCount },
    (_, position) => new Cannon(pieces, position, smoke),
  );
  const wall = new Wall(pieces, dust);
  const mash = new Mash(pieces, cast.length, { splashes, chips });
  const crates = yard.covers.map(() =>
    [0, 1].map(() =>
      pieces.add((crate) =>
        buildCrate(crate, { ...cover, height: crateHeight }),
      ),
    ),
  );
  const potatoes = Array.from({ length: mostPotatoes }, () =>
    pieces.add(buildPotato),
  );
  pieces.bake(baker, materials);
  flying.bake(baker, materials);
  let beat = 0;

  return {
    objects: [
      materials.createGroup(baker.bake(ground, { toneOf })),
      pieces.object,
      flying.object,
    ],
    framing: { center: new Vector3(0, 0.5, 0), extent: 12, lineScale: 1.05 },
    turnToCamera: 0.6,

    shotFor({ phase }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase === "RANKING") return { ...finaleShot, pace: 2.4 };
      return { ...gameShot, pace: 2.6 };
    },

    performFor(position, { phase, pawns, winners }) {
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (yard.isGunner(position)) {
        if (phase === "RANKING") {
          const hasWon = winners.includes(position);
          return { action: hasWon ? "CHEER" : "FALL" };
        }
        // Nobody with any sense stands upright behind this thing.
        const isBurning = findFuse(yard, pawn) !== undefined;
        return { action: isBurning ? "DUCK" : "BRACE" };
      }
      if (pawn.staggerSteps === 0) return undefined;
      return { action: pawn.y > 0.05 ? "FALL" : "SULK" };
    },

    advance(moment, seconds, isCalm) {
      const { phase, pawns, seenStep } = moment;
      const own = readOwn();
      beat += isCalm ? 0 : seconds;
      const shown = showYard(yard, moment, own);
      let shake = wall.show(yard, seenStep) ? 0.05 : 0;
      cannons.forEach((cannon, position) => {
        const pawn = pawns[position];
        if (!pawn) return;
        const step = findShownStep(position, own, moment);
        const isAiming = phase === "PLAYING" || phase === "COUNTDOWN";
        const isOff = cannon.show(yard, pawn, step, shown.crates, {
          isAiming,
          beat,
        });
        if (isOff) shake = Math.max(shake, 0.03);
      });
      showCrates(yard, crates, shown);
      showPotatoes(potatoes, shown);
      if (mash.show(shown)) shake = 0.06;
      if (shake > 0 && !isCalm) camera.shake(shake);
      for (const shower of [dust, smoke, splashes, chips]) {
        shower.advance(seconds);
      }
    },

    dress(figure, position, moment) {
      const pawn = moment.pawns[position];
      if (!pawn || hasFallen(pawn)) return;
      const step = findShownStep(position, readOwn(), moment);
      mash.dress(yard, figure, position, step);
    },
  };
}

function showCrates(
  yard: Yard,
  joints: readonly (readonly Bone[])[],
  { crates }: ShownYard,
): void {
  yard.covers.forEach(({ x, z }, index) => {
    joints[index]?.forEach((joint, level) => {
      if (level >= (crates[index] ?? 0)) return hidePiece(joint);
      joint.position.set(x, (level + 0.5) * crateHeight, z);
      // Nobody has stacked them with care.
      joint.rotation.y = level * (index % 2 ? 0.09 : -0.07);
      joint.scale.setScalar(1);
    });
  });
}

function showPotatoes(joints: readonly Bone[], { potatoes }: ShownYard): void {
  joints.forEach((joint, index) => {
    const potato = potatoes[index];
    if (!potato) return hidePiece(joint);
    const { x, y, z, age } = potato;
    joint.position.set(x, y + rules.potato.radius, z);
    joint.rotation.set(age * 0.17, 0, age * 0.42);
    joint.scale.setScalar(1);
  });
}

/** Exactly as large as in the rules, but nobody grows perfectly round. */
function buildPotato(potato: Thing): void {
  const { radius } = rules.potato;
  const body = addPart(potato, createBall(radius, 16, 11), cel("#c48f48"));
  body.scale.set(1.16, 0.9, 0.98);
  for (const [x, y, z] of [
    [0.6, 0.55, 0.45],
    [-0.75, 0.3, 0.5],
    [0.2, -0.7, 0.55],
    [-0.3, 0.6, -0.6],
    [0.8, -0.2, -0.5],
  ] as const) {
    addPart(potato, createBall(0.045, 7, 5), cel("#7a5226"), [
      x * radius,
      y * radius,
      z * radius,
    ]);
  }
}

function ball(radius: number, color: string) {
  return (piece: Thing) => {
    addPart(piece, createBall(radius, 9, 7), cel(color));
  };
}

function board(length: number) {
  return (piece: Thing) => {
    const wood = cel(length > 0.4 ? palette.plank : palette.palePlank);
    addPart(piece, createBlock(length, 0.12, 0.05), wood);
  };
}
