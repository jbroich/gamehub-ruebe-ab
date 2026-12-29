import { Group, Vector3 } from "three";
import { guardDog, type Yard } from "../../../shared/minigames/guard-dog.ts";
import { findGrowth } from "../../../shared/minigames/field-size.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import { actionOf } from "../figures/follow-pawn.ts";
import { palette } from "../ink/palette.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import { type Shot, stepBack } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Bites } from "./bites.ts";
import { buildButchersYard } from "./butchers-yard.ts";
import { Chains, tensionOf } from "./chains.ts";
import { Costume } from "./costume.ts";
import { Sausages } from "./sausages.ts";

export const fieldOfView = 34;

/** From above the front, so that every tree has a side that everybody sees. */
export function createGameShot(figureCount: number): Shot {
  const { width } = findGrowth(figureCount);
  const shot: Shot = { position: [0, 7.9, 11.7], target: [0, 0.65, 0.35] };
  return stepBack(shot, 1 + 0.95 * (width - 1));
}

/** The explanation covers the left side, so everything else is on the right. */
function createIntroShot(yard: Yard): Shot {
  const { x, z } = yard.anchorOf(0);
  // Past the hydrant, and nobody stands in front of the dog.
  return {
    position: [x - 3.6, 2.1, z + 7.8],
    target: [x - 1.5, 1.45, z + 1.4],
  };
}

/** Slower than this, whoever pulls does nothing else. */
const pullingSpeed = 1;
/** So long, a dog enjoys that it has caught somebody. */
const proudSeconds = 0.9;

/** Kettenhund: the yard behind the butcher's, some trees and a short chain. */
export function buildGuardDogScenery(yard: Yard): BuildScenery {
  return (workshop) => createScenery(workshop, yard);
}

function createScenery(workshop: Workshop, yard: Yard): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { dogCount, plan } = yard;
  const introShot = createIntroShot(yard);
  const gameShot = createGameShot(cast.length);
  const toneOf = emphasizeField(baker);
  const place = new Group();
  buildButchersYard(place, plan);

  const goods = new Pieces();
  const sausages = new Sausages(goods, yard, cast.slice(dogCount));
  goods.bake(baker, materials);
  const pieces = new Pieces();
  const chains = new Chains(pieces, yard);
  const bites = new Bites(pieces, dogCount);
  const costumes = cast
    .slice(0, dogCount)
    .map((name) => new Costume(pieces, name));
  const dust = new Debris(pieces, {
    shapes: [cloud(0.13, "#b98f5c"), cloud(0.1, "#cfa874")],
    count: 22,
    life: 0.42,
    gravity: -1.2,
    size: [0.5, 1.6],
    spin: 0.1,
  });
  const scraps = new Debris(pieces, {
    shapes: [
      chip(0.14, 0.1, "#dd5a34", 0.08),
      chip(0.1, 0.1, palette.bone, 0.06),
      chip(0.12, 0.08, "#c8472b", 0.08),
    ],
    count: 24,
    life: 0.7,
    gravity: 16,
  });
  pieces.bake(baker, materials);

  let beat = 0;
  let passed = 0;
  let isStill = false;
  /** How often everybody was hit, to notice when it happens again. */
  const staggers = cast.map(() => 0);
  /** Since when each of the dogs has caught somebody. */
  const secondsSinceBite = Array.from({ length: dogCount }, () => Infinity);

  function noticeHits(pawns: readonly Pawn[]): void {
    pawns.forEach((pawn, position) => {
      const { staggerSteps, x, y, z } = pawn;
      const isHit = staggerSteps > (staggers[position] ?? 0) + 1;
      staggers[position] = staggerSteps;
      if (!isHit) return;
      if (yard.isDog(position)) {
        // The chain was shorter than the dog thought.
        bites.hit(x, y + 1.1, z + 0.4, 0.75);
        dust.burst([x, 0.2, z], 4, [0, 0.6, 0], 1.6);
        camera.shake(0.07);
        return;
      }
      const isBitten = staggerSteps > guardDog.tripSteps;
      if (isBitten) {
        bites.hit(x, y + 1.25, z + 0.2, 0.82);
        const dog = findClosestDog(pawn, pawns.slice(0, dogCount));
        secondsSinceBite[dog] = 0;
        camera.shake(0.06);
      }
      scraps.burst([x, 0.9, z], isBitten ? 6 : 3, [0, 3.4, 0], 2);
      dust.burst([x, 0.15, z], 4, [0, 0.5, 0], 1.4);
    });
  }

  return {
    hasOwnTeamWear: true,
    objects: [
      materials.createGroup(baker.bake(place, { toneOf })),
      goods.object,
      pieces.object,
    ],
    framing: {
      center: new Vector3(0, 0, -0.5),
      extent: plan.halfWidth + 4.8,
      lineScale: 1.05,
    },

    turnToCamera: 0.5,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      return { ...findVictoryShot(winners, pawns, dogCount), pace: 2.2 };
    },

    performFor(position, { pawns, phase }) {
      const pawn = pawns[position];
      if (!pawn || phase === "EXPLAINING") return undefined;
      const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
      const isStanding = speed < pullingSpeed && actionOf(pawn) !== "SHOVE";
      if (yard.isDog(position)) {
        const isProud = (secondsSinceBite[position] ?? 0) < proudSeconds;
        return isProud && isStanding && pawn.staggerSteps === 0
          ? { action: "CHEER" }
          : undefined;
      }
      if (!isStanding || (pawn.pullSteps ?? 0) === 0) return undefined;
      const tree = plan.trees[yard.findTree(pawn) ?? -1];
      if (!tree || pawn.y > 0) return undefined;
      // Whatever they looked at before, now it is all about the sausage.
      const heading = Math.atan2(tree.x - pawn.x, tree.z - pawn.z);
      return { action: "TUG", heading: heading * 0.85 };
    },

    advance({ pawns, step, phase }, seconds, isCalm) {
      beat += seconds;
      passed = seconds;
      isStill = isCalm;
      const isRunning = phase === "PLAYING" || phase === "COUNTDOWN";
      sausages.show(pawns, step, seconds, isCalm);
      chains.show(pawns, isRunning);
      bites.show(pawns);
      noticeHits(pawns);
      const { target } = camera;
      const { position } = camera.camera;
      const ground = Math.hypot(position.x - target.x, position.z - target.z);
      bites.advance(seconds, Math.atan2(position.y - target.y, ground));
      dust.advance(seconds);
      scraps.advance(seconds);
      secondsSinceBite.forEach((since, dog) => {
        secondsSinceBite[dog] = since + seconds;
      });
    },

    dress(figure, position, { pawns }: Moment) {
      const pawn = pawns[position];
      if (!pawn) return;
      const costume = costumes[position];
      if (costume) {
        const excitement = 1 - tensionOf(yard, position, pawn) * 0.6;
        costume.wear(figure, excitement, isStill ? 0 : beat);
      } else sausages.dress(figure, position - dogCount, pawn, passed);
    },
  };
}

function findClosestDog(pawn: Pawn, dogs: readonly Pawn[]): number {
  const distances = dogs.map(({ x, z }) => Math.hypot(x - pawn.x, z - pawn.z));
  return distances.indexOf(Math.min(...distances));
}

/** The ranking covers the left side, so the winners stand on the right. */
function findVictoryShot(
  winners: readonly number[],
  pawns: readonly Pawn[],
  dogCount: number,
): Shot {
  const standing = pawns.filter((_, position) => winners.includes(position));
  const count = Math.max(1, standing.length);
  const x = standing.reduce((sum, pawn) => sum + pawn.x, 0) / count;
  const z = standing.reduce((sum, pawn) => sum + pawn.z, 0) / count;
  const farthest = Math.max(1, ...standing.map((pawn) => Math.abs(pawn.x - x)));
  const isAlone = winners.length <= dogCount;
  // Thieves are all over the yard, a dog is where its chain is.
  const distance = isAlone ? 6.4 + farthest * 1.2 : 6 + farthest * 2.2;
  return {
    position: [x - distance * 0.06, 1.6 + distance * 0.3, z + distance],
    target: [x - distance * 0.15, 0.9, z],
  };
}
