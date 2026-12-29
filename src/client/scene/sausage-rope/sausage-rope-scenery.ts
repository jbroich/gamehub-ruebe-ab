import { Group, Vector3 } from "three";
import {
  planRow,
  readSkipping,
  type Row,
  sausageRope,
} from "../../../shared/minigames/sausage-rope.ts";
import {
  findHandX,
  findPlaceOf,
  findSweeps,
} from "../../minigames/sausage-rope/chain.ts";
import { HitWatch } from "../../minigames/sausage-rope/hit-watch.ts";
import { cloud, chip, Debris } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { stopTumbling, tumble } from "../minigame/tumble.ts";
import { Bumps } from "./bumps.ts";
import { buildButchery } from "./butchery.ts";
import { Chains } from "./chains.ts";
import { Cooks } from "./cooks.ts";

export const fieldOfView = 34;

/** How far somebody is swept along before they come back down, in meters. */
const drift = 0.9;
/** In turns, from the ground to the ground. */
const somersaults = 2;

/** The row, both cooks, and the chain at its highest point. */
export function createGameShot(figureCount: number): Shot {
  // Two of them are not closer, because the cooks are just as high.
  const extra = Math.max(0, findHandX(figureCount) - 4.45);
  return {
    position: [0, 5.8 + 0.2 * extra, 13.4 + 1.1 * extra],
    target: [0, 2.06 + 0.2 * extra, 0],
  };
}

/** Wurstspringen: the sausage kitchen, and two cooks who are bored. */
export function buildSausageRopeScenery(row: Row): BuildScenery {
  return (workshop) => createScenery(workshop, row);
}

function createScenery(workshop: Workshop, row: Row): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const handX = findHandX(cast.length);
  const kitchen = new Group();
  buildButchery(kitchen, handX);
  const pieces = new Pieces();
  const shadows = new Pieces();
  const chains = new Chains(pieces, shadows, row);
  const cooks = new Cooks(pieces, handX);
  const bumps = new Bumps(pieces, cast);
  const dust = new Debris(pieces, {
    shapes: [cloud(0.13, "#f2ead6"), cloud(0.1, "#dccfae")],
    count: 26,
    life: 0.5,
    gravity: -0.6,
    size: [0.6, 1.3],
    spin: 0.2,
  });
  const scraps = new Debris(pieces, {
    shapes: [chip(0.12, 0.1, "#c8472b"), chip(0.09, 0.12, "#f4d9a0")],
    count: 20,
    life: 0.9,
    gravity: 13,
  });
  pieces.bake(baker, materials);
  shadows.bake(baker, materials);
  const gameShot = createGameShot(cast.length);
  const { halfWidth } = planRow(cast.length);
  const middle = new Vector3();
  const sides = cast.map(() => 1);
  const hits = new HitWatch();
  let time = 0;
  let shownStep = 0;
  let elapsed = 0;

  return {
    objects: [
      materials.createGroup(baker.bake(kitchen)),
      shadows.object,
      pieces.object,
    ],
    framing: {
      center: new Vector3(0, 0.5, -0.8),
      extent: handX + 4.5,
      lineScale: 1.05,
    },

    shotFor({ phase, pawns, winners }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side.
        const [, y, z] = gameShot.position;
        return {
          position: [-4, y, z * 1.12],
          target: [-3.8, gameShot.target[1], 0],
          pace: 3,
        };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner) {
        return {
          position: [winner.x - 0.8, 2.6, 7.4],
          target: [winner.x - 1.6, 1.1, 0],
          pace: 2.8,
        };
      }
      return { ...gameShot, pace: 2.4 };
    },

    advance({ seenStep, pawns }, seconds, isCalm) {
      elapsed = seconds;
      time += isCalm ? 0 : seconds;
      const { details } = row;
      const sweeps = findSweeps(details, shownStep, seenStep);
      // Whoever opens the page later does not see all of them at once.
      if (sweeps.length > 0 && seenStep - shownStep < 15) {
        for (let spot = -2; spot <= 2; spot++) {
          const x = (spot / 2) * (halfWidth + 0.5);
          const { side = 1 } = sweeps[0] ?? {};
          dust.burst([x, 0.12, side * 0.3], 2, [0, 0.7, side * 1.6], 0.9);
        }
        if (!isCalm) camera.shake(0.03);
      }
      shownStep = seenStep;
      const hands = chains.show(seenStep);
      const place = findPlaceOf(details, 0, seenStep);
      cooks.show(hands, {
        time,
        effort: place.bulge * Math.max(0, 1 - Math.abs(place.height)),
        isTeasing: place.isWaiting && place.bulge === 1 && !isCalm,
      });
      for (const { position, sweptAt } of hits.look(pawns)) {
        const { x = 0 } = pawns[position] ?? {};
        const sweep = details.swings.find(({ fall }) => fall?.to === sweptAt);
        const side = sweep?.fall?.side ?? 1;
        sides[position] = side;
        scraps.burst([x, 0.7, 0], 7, [0, 4.4, side * 1.6], 2.6);
        dust.burst([x, 0.4, 0], 4, [0, 1.6, side], 1.6);
        camera.shake(0.12);
      }
      dust.advance(seconds);
      scraps.advance(seconds);
    },

    direct(figure, position, { pawns, phase, seenStep, step }) {
      const pawn = pawns[position];
      const isFlying =
        pawn && phase !== "RANKING" && pawn.staggerSteps > 0 && pawn.y > 0;
      if (!isFlying) {
        stopTumbling(figure);
        return false;
      }
      const { sweptAt = 0 } = readSkipping(pawn);
      const { sweptSteps, sweptHeight } = sausageRope;
      // How far they are follows from how high they are, up and down again.
      const rise = Math.sqrt(Math.max(0, 1 - pawn.y / sweptHeight));
      const clock = position === workshop.own ? step - row.lag : seenStep;
      const isRising = clock - sweptAt < sweptSteps / 2;
      const share = isRising ? (1 - rise) / 2 : (1 + rise) / 2;
      const side = sides[position] ?? 1;
      middle.set(
        pawn.x +
          0.25 * Math.sin(position * 2.6 + sweptAt) * Math.sin(Math.PI * share),
        pawn.y + 0.85,
        side * drift * Math.sin(Math.PI * share),
      );
      figure.speed = 0;
      figure.perform("FALL");
      // Their feet are gone first, so the head goes the other way.
      tumble(figure, middle, 0, -side * somersaults * 2 * Math.PI * share);
      return true;
    },

    dress(figure, position, { pawns }) {
      const pawn = pawns[position];
      const count = pawn ? readSkipping(pawn).bumps : 0;
      bumps.show(figure, position, count, elapsed);
    },
  };
}
