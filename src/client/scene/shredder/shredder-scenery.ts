import { type Bone, Group, MathUtils, Vector3 } from "three";
import { bladesZ, type Belt } from "../../../shared/minigames/shredder.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, layDown } from "../ink/parts.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import type {
  BuildScenery,
  Exit,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import { addRails, buildBelt } from "../minigame/moving-belt.ts";
import { Pieces } from "../minigame/pieces.ts";
import { createPanel } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { buildHall } from "./hall.ts";
import { addLightBarrier } from "./light-barrier.ts";
import { crushedShareOf, Load } from "./load.ts";
import { buildMachine } from "./machine.ts";
import { beltEndZ, floorY, teethZ, usualHalfWidth } from "./measures.ts";
import { Splinters } from "./splinters.ts";
import { Warnings } from "./warnings.ts";

export const fieldOfView = 36;

/** During the game, the whole belt is visible, up to where crates come from. */
export const gameShot: Shot = {
  position: [0.15, 4.6, 15.8],
  target: [0, 0.18, 0],
};
/**
 * Before it, the gang and the machine introduce themselves. The explanation
 * covers the left side, so everything else is on the right.
 */
function createIntroShot(halfWidth: number): Shot {
  const size = halfWidth / usualHalfWidth;
  return {
    position: [-1.5 * size, 1 + 1.6 * size, 2 + 9.4 * size],
    target: [-2.1 * size, 1.45, -1.4],
  };
}

/** So long, the machine needs to swallow somebody. */
const swallowSeconds = 0.32;
const streakCount = 30;
const streakRange = { from: teethZ + 0.3, to: 10.5 } as const;

/** Häcksler: a belt, a machine and everything that ends in it. */
export function buildShredderScenery(belt: Belt): BuildScenery {
  return (workshop) => createScenery(workshop, belt);
}

function createScenery(workshop: Workshop, belt: Belt): Scenery {
  const { halfWidth } = belt;
  const { baker, materials, camera, cast } = workshop;
  const toneOf = emphasizeField(baker);
  const hall = new Group();
  buildHall(addGroup(hall), halfWidth);
  addRails(hall, { halfWidth, from: teethZ, to: beltEndZ }, floorY);
  addLightBarrier(hall, halfWidth);
  const beltScenery = buildBelt(workshop, {
    halfWidth,
    // Below the machine, nobody sees where it ends.
    from: teethZ - 1.2,
    to: beltEndZ,
  });
  const pieces = new Pieces();
  const machine = buildMachine(workshop, pieces, halfWidth);
  const load = new Load(pieces, halfWidth);
  const flying = new Pieces();
  const splinters = new Splinters(flying, cast);
  const warnings = new Warnings(pieces);
  const streaks = new Streaks(pieces, halfWidth);
  pieces.bake(baker, materials);
  flying.bake(baker, materials);
  const introShot = createIntroShot(halfWidth);

  let beat = 0;
  /** Counts down after somebody was swallowed, because that is a mouthful. */
  let chewing = 0;
  /** Which part of a splinter is due. A few of them fly for every crate. */
  let dueSplinters = 0;

  return {
    objects: [
      materials.createGroup(baker.bake(hall, { toneOf })),
      beltScenery.object,
      machine.object,
      pieces.object,
      flying.object,
    ],
    framing: {
      center: new Vector3(0, 0.5, 0.5),
      extent: 8.5 + halfWidth,
      lineScale: 1.1,
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [pawn.x * 0.8 + 0.3, 2.5, pawn.z + 6.6],
        target: [pawn.x * 0.8 - 1.1, 1.25, pawn.z - 0.6],
        pace: 2.8,
      };
    },

    advance({ step }, seconds, isCalm) {
      const distance = belt.distanceAt(step);
      const items = belt.itemsAt(step);
      beat += seconds;
      chewing = Math.max(0, chewing - seconds);
      beltScenery.move(distance);
      machine.turn(distance);
      load.show(items, distance);
      warnings.show(belt, step, isCalm);
      streaks.show(distance, isCalm);

      let strength = chewing > 0 ? 1 : 0;
      for (const item of items) {
        const crushed = crushedShareOf(item);
        if (crushed === 0 || seconds === 0) continue;
        strength = Math.max(strength, 0.6);
        dueSplinters += seconds * 34;
        const count = Math.floor(dueSplinters);
        dueSplinters -= count;
        const place = { x: item.x, y: 0.5, z: teethZ + 0.1 };
        splinters.burst(item.kind, place, count, 0.75);
      }
      splinters.advance(seconds);
      machine.rattle(isCalm ? 0 : strength, beat);
    },

    groundBelow: (pawn, { step }) => findGround(belt, pawn, step),

    takeOut({ figure, position, pawn, seconds }: Exit) {
      const name = cast[position];
      if (seconds === 0 && name) {
        splinters.burstAll(name, { x: pawn.x, y: 0.9, z: teethZ + 0.2 });
        camera.shake(0.09);
        chewing = 0.7;
      }
      const share = seconds / swallowSeconds;
      figure.object.visible = share < 1;
      if (share >= 1) return;
      // Right between the drums, where the teeth hide the rest.
      const pull = MathUtils.smoothstep(share, 0, 1);
      figure.position.set(pawn.x, 0.35 * pull, bladesZ - 1.5 * pull);
    },
  };
}

/** Where the marker of a pawn lies: on the belt, or on the crate below it. */
function findGround(belt: Belt, pawn: Pawn, step: number): number {
  let ground = 0;
  for (const item of belt.itemsAt(step)) {
    const isAbove =
      Math.abs(pawn.x - item.x) <= item.halfWidth &&
      Math.abs(pawn.z - item.z) <= item.halfDepth &&
      item.height <= pawn.y + 0.01;
    if (isAbove) ground = Math.max(ground, item.height);
  }
  return ground;
}

/** White strokes that rush past, as in every drawing of something fast. */
class Streaks {
  readonly #streaks: { joint: Bone; x: number; start: number; pace: number }[];

  constructor(pieces: Pieces, halfWidth: number) {
    const { between } = createRandom(5);
    this.#streaks = Array.from({ length: streakCount }, () => {
      const length = between(0.45, 1.4);
      const joint = pieces.add((streak) => {
        const paint = flat(palette.bone, { isPulledForward: true });
        layDown(addDecal(streak, createPanel(0.03, length), paint));
      });
      const reach = halfWidth - 0.2;
      const range = streakRange.to - streakRange.from;
      return {
        joint,
        x: between(-reach, reach),
        start: between(0, range),
        pace: between(1.15, 1.9),
      };
    });
  }

  /** In calm times, they lie on the belt like everything else. */
  show(distance: number, isCalm: boolean): void {
    const range = streakRange.to - streakRange.from;
    for (const { joint, x, start, pace } of this.#streaks) {
      const moved = start + distance * (isCalm ? 1 : pace);
      joint.position.set(x, 0.008, streakRange.to - (moved % range));
    }
  }
}
