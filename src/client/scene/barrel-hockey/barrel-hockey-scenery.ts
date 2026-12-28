import { Group, MathUtils, Vector3 } from "three";
import {
  type Barrel,
  barrelHockey,
  countBarrels,
  readBarrels,
  type Rink,
} from "../../../shared/minigames/barrel-hockey.ts";
import { shoveSpeed, type Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import { palette } from "../ink/palette.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { BarrelView } from "./barrel.ts";
import { buildColdStore, findHookPlace } from "./cold-store.ts";
import { buildFish } from "./fish.ts";
import { teamColors } from "./measures.ts";
import { Scarf } from "./scarf.ts";

export const fieldOfView = 34;

/** From above the front, with both goals in the picture. */
export function createGameShot(halfWidth: number): Shot {
  const more = halfWidth - 6.1;
  return {
    position: [0, 7.9 + 1.15 * more, 13 + 1.6 * more],
    target: [0, 0.75, 0.1 + 0.1 * more],
  };
}

/** The explanation covers the left side, so everything else is on the right. */
const introShot: Shot = {
  position: [-3.9, 2.7, 7.4],
  target: [-1.15, 0.95, 0],
};

/** What happens to somebody a barrel has rolled over, as a share of the height. */
const flatHeight = 0.24;
/** A shove takes fewer steps than this, a barrel more. */
const usualStagger = 12;
/** From one step to the next, only a kick or a wall changes the speed that much. */
const hardHit = 2.6;

/** Fasshockey: a cold store, two goals and a barrel full of herring. */
export function buildBarrelHockeyScenery(rink: Rink): BuildScenery {
  return (workshop) => createScenery(workshop, rink);
}

function createScenery(workshop: Workshop, rink: Rink): Scenery {
  const { baker, materials, camera, cast, own } = workshop;
  const store = new Group();
  buildColdStore(store, rink, own < 0 ? undefined : rink.teamOf(own));
  const pieces = new Pieces();
  const barrelViews = Array.from(
    { length: countBarrels(cast.length) },
    () => new BarrelView(pieces),
  );
  const scarves = cast.map(
    (name, position) =>
      new Scarf(pieces, name, teamColors[rink.teamOf(position)]),
  );
  const fish = ([0, 1] as const).map((team) =>
    Array.from({ length: barrelHockey.goalsToWin }, (_, goal) => {
      const joint = pieces.add(buildFish);
      joint.position.copy(findHookPlace(team, goal));
      joint.position.y -= 0.42;
      hidePiece(joint);
      return joint;
    }),
  );
  const chips = new Debris(pieces, {
    shapes: [
      chip(0.12, 0.07, "#e6f6f6", 0.06),
      chip(0.08, 0.08, "#a9d8e2", 0.07),
      chip(0.16, 0.05, "#d0ecf0", 0.05),
    ],
    count: 36,
    life: 0.6,
    gravity: 17,
  });
  const herrings = new Debris(pieces, {
    shapes: [buildFish, chip(0.42, 0.1, palette.plank, 0.05), buildFish],
    count: 24,
    life: 1.1,
    gravity: 13,
  });
  const puffs = new Debris(pieces, {
    shapes: [cloud(0.13, "#e6f4f4"), cloud(0.1, "#c4e2e8")],
    count: 18,
    life: 0.4,
    gravity: -1,
    size: [0.5, 1.6],
    spin: 0.1,
  });
  pieces.bake(baker, materials);

  const gameShot = createGameShot(rink.halfWidth);
  let beat = 0;
  let before: readonly Barrel[] = [];
  let knownGoals = 0;
  /** Since every fish was hung up. */
  let secondsSinceGoal = Infinity;
  const staggers = cast.map(() => 0);

  function noticeBarrel(barrel: Barrel, last: Barrel | undefined): void {
    if (!last || last.number !== barrel.number) return;
    const { x, y, z } = barrel;
    if (last.y > 0.1 && y < 0.02) {
      chips.burst([x, 0.2, z], 12, [0, 3.4, 0], 3);
      camera.shake(0.09);
    }
    const change = Math.hypot(
      barrel.velocityX - last.velocityX,
      barrel.velocityZ - last.velocityZ,
    );
    if (y < 0.1 && change > hardHit) {
      const strength = Math.min(1, change / shoveSpeed);
      const count = Math.round(3 + 6 * strength);
      chips.burst([x, 0.3, z], count, [0, 2.6, 0], 2.4);
      camera.shake(0.045 * strength);
    }
  }

  function noticeGoals(isCalm: boolean, seconds: number): void {
    const { goals } = rink.details;
    secondsSinceGoal += seconds;
    if (goals.length > knownGoals) {
      const goal = goals.at(-1);
      const side = goal?.team === 0 ? 1 : -1;
      const place = [
        side * (rink.halfWidth + 0.6),
        0.8,
        before[goal?.barrel ?? 0]?.z ?? 0,
      ] as const;
      if (goal && !isCalm)
        herrings.burst(place, 14, [-side * 2.4, 5, 0.4], 2.8);
      camera.shake(0.12);
      secondsSinceGoal = 0;
    }
    knownGoals = goals.length;
    fish.forEach((joints, team) => {
      const count = rink.countGoals(team === 0 ? 0 : 1);
      joints.forEach((joint, index) => {
        if (index >= count) return hidePiece(joint);
        const isNew = index === count - 1 && secondsSinceGoal < 1.2;
        const swing = isNew ? 0.7 * Math.exp(-2.4 * secondsSinceGoal) : 0.03;
        joint.rotation.z = swing * Math.sin(beat * 9 + index);
        joint.scale.setScalar(1.35);
      });
    });
  }

  return {
    hasOwnTeamWear: true,
    objects: [materials.createGroup(baker.bake(store)), pieces.object],
    framing: {
      center: new Vector3(0, 0, -0.4),
      extent: rink.halfWidth + 5,
      lineScale: 1.05,
    },

    turnToCamera: 0.5,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      return { ...findVictoryShot(winners, pawns), pace: 2.2 };
    },

    advance({ pawns, phase }, seconds, isCalm) {
      beat += seconds;
      const barrels = readBarrels(pawns);
      // For the explanation, it already lies there. Then it goes up to the
      // ceiling and waits for the start signal.
      const isExplained = phase === "EXPLAINING";
      barrels.forEach((barrel, index) => {
        const shown = isExplained ? { ...barrel, y: 0 } : barrel;
        barrelViews[index]?.show(shown, beat);
        if (phase === "PLAYING") noticeBarrel(barrel, before[index]);
      });
      before = barrels;
      noticeGoals(isCalm, seconds);
      chips.advance(seconds);
      herrings.advance(seconds);
      puffs.advance(seconds);
    },

    dress(figure, position, { pawns }: Moment) {
      const pawn = pawns[position];
      if (!pawn) return;
      const wasUp = (staggers[position] ?? 0) <= usualStagger;
      staggers[position] = pawn.staggerSteps;
      if (wasUp && pawn.staggerSteps > usualStagger) {
        puffs.burst([pawn.x, 0.2, pawn.z], 5, [0, 0.8, 0], 1.7);
        camera.shake(0.06);
      }
      const size = figure.object.scale.x;
      figure.object.scale.y = size * heightOf(pawn);
      figure.object.updateMatrix();
      scarves[position]?.wear(figure, beat);
    },
  };
}

/** Flat as a pancake for a moment, and then back with a bit too much of it. */
function heightOf({ staggerSteps }: Pawn): number {
  const { flattenSteps } = barrelHockey;
  const flat = flattenSteps - usualStagger;
  if (staggerSteps <= 0) return 1;
  if (staggerSteps > usualStagger) {
    const age = flattenSteps - staggerSteps;
    return MathUtils.lerp(1, flatHeight, Math.min(1, age / Math.min(2, flat)));
  }
  return 1;
}

/** The ranking covers the left side, so the winners stand on the right. */
function findVictoryShot(
  winners: readonly number[],
  pawns: readonly Pawn[],
): Shot {
  const standing = pawns.filter((_, position) => winners.includes(position));
  const count = Math.max(1, standing.length);
  const x = standing.reduce((sum, pawn) => sum + pawn.x, 0) / count;
  const z = standing.reduce((sum, pawn) => sum + pawn.z, 0) / count;
  const farthest = Math.max(1, ...standing.map((pawn) => Math.abs(pawn.x - x)));
  const distance = 5.6 + farthest * 1.7;
  return {
    position: [x - distance * 0.06, 1.5 + distance * 0.28, z + distance],
    target: [x - distance * 0.17, 0.95, z],
  };
}
