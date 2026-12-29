import { Color, Group, Vector3 } from "three";
import {
  alleyPainters as rules,
  findAlley,
  findEmptySteps,
  findPainter,
  findSmear,
} from "../../../shared/minigames/alley-painters.ts";
import { characterNames, colorOf } from "../../characters.ts";
import {
  findNewSmear,
  type PaintWatch,
} from "../../minigames/alley-painters/paint-watch.ts";
import type { Coat } from "../figures/coating.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { Debris, puff } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { buildAlley } from "./alley.ts";
import { Buckets } from "./buckets.ts";
import { PaintedStones } from "./painted-stones.ts";

export const fieldOfView = 34;

/** In seconds, between two drops out of the same bucket. */
const secondsPerDrop = 0.09;

/** The whole alley, from high enough to see who has how much of it. */
export function createGameShot(figureCount: number): Shot {
  const extra = findAlley(figureCount).halfWidth - 6;
  return {
    position: [0, 8.45 + 0.87 * extra, 12.4 + 1.95 * extra],
    target: [0, 0, 0.65 * extra - 0.12],
  };
}

/** Gassenmaler: an old alley that somebody wanted to have a bit more colorful. */
export function buildAlleyPaintersScenery(watch: PaintWatch): BuildScenery {
  return (workshop) => createScenery(workshop, watch);
}

function createScenery(workshop: Workshop, watch: PaintWatch): Scenery {
  const { baker, materials, camera, cast, own } = workshop;
  const { figureCount, floor } = watch;
  const colors = cast.map((name) => colorOf(characterNames.indexOf(name)));
  const plan = new Group();
  buildAlley(plan, figureCount, colors);
  const stones = new PaintedStones(workshop, floor, colors);
  const pieces = new Pieces();
  const buckets = new Buckets(pieces, colors);
  /** Of every color, large ones for a splash and small ones for the way. */
  const splashes = colors.map(
    (color) =>
      new Debris(pieces, {
        shapes: [puff(0.12, color), puff(0.08, color), puff(0.17, color)],
        count: 14,
        life: 0.75,
        gravity: 13,
        lowest: 0.02,
      }),
  );
  const drops = colors.map(
    (color) =>
      new Debris(pieces, {
        shapes: [puff(0.055, color)],
        count: 5,
        life: 0.5,
        gravity: 13,
        lowest: 0.02,
      }),
  );
  pieces.bake(baker, materials);
  const coats = colors.map((color): Coat => {
    const glow = new Color(color).multiplyScalar(0.42);
    return { color, strength: 1.15, glow: `#${glow.getHexString()}` };
  });
  const gameShot = createGameShot(figureCount);
  const shown: (Pawn | undefined)[] = cast.map(() => undefined);
  const sinceDrop = cast.map((_, index) => index * 0.013);
  let time = 0;
  let elapsed = 0;

  /** Everything that flies because of what somebody has just done. */
  function splash(position: number, pawn: Pawn): void {
    const before = shown[position];
    shown[position] = pawn;
    const by = findNewSmear(before, pawn);
    if (by !== undefined) {
      splashes[by]?.burst([pawn.x, 1.5, pawn.z], 13, [0, 3.4, 0.6], 2.7);
      if (position === own || by === own) camera.shake(0.05);
      return;
    }
    const hasPoured = findEmptySteps(pawn) > findEmptySteps(before);
    if (!hasPoured || !before) return;
    const { x, z, facingX, facingZ } = pawn;
    const speed = [facingX * 3.4, 2.4, facingZ * 3.4] as const;
    const from = [x + facingX * 0.6, 1, z + facingZ * 0.6] as const;
    splashes[position]?.burst(from, 6, speed, 0.9);
  }

  function drip(position: number, pawn: Pawn, seconds: number): void {
    sinceDrop[position] = (sinceDrop[position] ?? 0) + seconds;
    const painter = findPainter(pawn, position);
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    if ((sinceDrop[position] ?? 0) < secondsPerDrop) return;
    sinceDrop[position] = 0;
    if (painter === undefined || speed < 0.6) return;
    const isSmeared = findSmear(pawn) !== undefined;
    const from = [
      pawn.x - pawn.facingZ * 0.35,
      isSmeared ? 1.1 : 0.4,
      pawn.z + pawn.facingX * 0.35,
    ] as const;
    drops[painter]?.burst(from, 1, [0, 0.6, 0], 0.5);
  }

  return {
    objects: [
      materials.createGroup(baker.bake(plan)),
      stones.object,
      pieces.object,
    ],
    framing: {
      center: new Vector3(0, 0, -0.5),
      extent: floor.halfWidth + 5,
      lineScale: 1.05,
    },

    shotFor({ phase, pawns, winners }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side.
        const [, y, z] = gameShot.position;
        return {
          position: [-4.2, y * 0.88, z * 1.06],
          target: [-3.9, 0.4, gameShot.target[2]],
          pace: 3,
        };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner) {
        return {
          position: [winner.x - 0.8, 3.4, winner.z + 7.4],
          target: [winner.x - 1.6, 1, winner.z],
          pace: 2.8,
        };
      }
      return { ...gameShot, pace: 2.4 };
    },

    coatFor(position, { pawns, phase }) {
      const smear = findSmear(pawns[position]);
      return smear && phase !== "RANKING" ? coats[smear.by] : undefined;
    },

    advance(moment, seconds, isCalm) {
      const { pawns, phase } = moment;
      elapsed = seconds;
      time += isCalm ? 0 : seconds;
      watch.follow(moment);
      stones.update();
      const isRunning = phase === "PLAYING" && moment.step <= rules.lastStep;
      pawns.forEach((pawn, position) => {
        splash(position, pawn);
        if (isRunning && !isCalm) drip(position, pawn, seconds);
      });
      for (const debris of [...splashes, ...drops]) debris.advance(seconds);
    },

    dress(figure, position, { pawns }) {
      const pawn = pawns[position];
      if (!pawn) return;
      buckets.show(position, figure, pawn, { time, seconds: elapsed });
    },
  };
}
