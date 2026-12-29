import { Group, MathUtils, Vector3 } from "three";
import {
  crateCraze as rules,
  dropLock,
  findFoot,
  findHookX,
  windAt,
  type Yard,
} from "../../../shared/minigames/crate-craze.ts";
import { crateSizes } from "../../../shared/minigames/crate-tower.ts";
import { stepsPerSecond, type Pawn } from "../../../shared/movement.ts";
import {
  viewSite,
  type SiteView,
} from "../../minigames/crate-craze/site-view.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Performance } from "../figures/follow-pawn.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Hook } from "./crane.ts";
import { Crates } from "./crates.ts";
import { fieldOfView, frameStart, frameTowers, frameWinner } from "./shots.ts";
import { Debris } from "./debris.ts";
import { LooseCrates } from "./loose-crates.ts";
import { pivotHeight } from "./measures.ts";
import { buildQuay } from "./quay.ts";
import { Weather } from "./weather.ts";

export { fieldOfView };

/** Nobody drops more of a kind in one round, so there are enough for a tower. */
export const cratesPerTower = 8;
/** So high above its place, an empty hook is out of the picture. */
const highestLift = 7;
/** Right above the heads of the gang. */
const firstLift = 1.7;
/** An empty hook is gone after so many steps. */
const liftSteps = 13;
/** And the next one needs so many until the figure can jump onto its crate. */
const arrivalSteps = 9;

/** Stapelwahn: a tower for everybody, right in front of a ship. */
export function buildCrateCrazeScenery(yard: Yard): BuildScenery {
  return (workshop) => createScenery(workshop, yard);
}

function createScenery(workshop: Workshop, yard: Yard): Scenery {
  const { baker, materials, camera, own } = workshop;
  const { figureCount } = yard;
  const toneOf = emphasizeField(baker);
  const quay = new Group();
  buildQuay(quay, figureCount);
  const pieces = new Pieces();
  const crates = new Crates(pieces, cratesPerTower * figureCount);
  const air = new Pieces();
  const hooks = Array.from({ length: figureCount }, () => new Hook(air));
  const weather = new Weather(air);
  const flying = new Pieces();
  const debris = new Debris(flying);
  const looseCrates = new LooseCrates();
  for (const group of [pieces, air, flying]) group.bake(baker, materials);
  const feet = Array.from({ length: figureCount }, (_, position) =>
    findFoot(position, figureCount),
  );
  const halfWidth = (feet.at(-1)?.x ?? 0) + 1.75;
  /** What the picture already showed of every tower. */
  const seen = feet.map(() => ({ collapsedAt: -1, crateCount: 0 }));
  let beat = 0;

  /** Everybody else is shown a bit in the past, just like their pawns. */
  const stepOf = (position: number, moment: Moment) =>
    position === own ? moment.step : moment.seenStep;
  const viewOf = (position: number, moment: Moment) =>
    viewSite(yard, position, stepOf(position, moment));

  function showTower(position: number, moment: Moment): SiteView {
    const view = viewOf(position, moment);
    const { site, shape } = view;
    const foot = feet[position] ?? { x: 0, z: 0 };
    const known = seen[position];
    site.tower.crates.forEach(({ kind }, index) => {
      const seat = shape.seats[index];
      if (!seat) return;
      const strain = Math.abs(shape.strains[index] ?? 0);
      // It creaks before it gives in.
      const fear = Math.max(0, strain - 0.72) * 0.05;
      const x = foot.x + seat.x + fear * Math.sin(beat * 61 + index);
      crates.show(kind, { ...seat, x }, foot.z);
    });
    const { collapse } = site;
    if (!known) return view;
    if (collapse && collapse.step !== known.collapsedAt) {
      known.collapsedAt = collapse.step;
      const age = (stepOf(position, moment) - collapse.step) / stepsPerSecond;
      looseCrates.drop(collapse, foot, age);
      if (collapse.pieces.length > 2 && age < 0.5) {
        camera.shake(Math.min(0.14, 0.03 * collapse.pieces.length));
      }
    } else if (site.tower.crates.length > known.crateCount) {
      const top = shape.seats.at(-1);
      const kind = site.tower.crates.at(-1)?.kind;
      if (top && kind) {
        debris.thud(
          { x: foot.x + top.x, y: top.y, z: foot.z },
          crateSizes[kind].halfWidth,
        );
      }
    }
    known.crateCount = site.tower.crates.length;
    return view;
  }

  function showHook(
    position: number,
    { site, hookY }: SiteView,
    moment: Moment,
  ): void {
    const hook = hooks[position];
    const pawn = moment.pawns[position];
    const foot = feet[position];
    if (!hook || !pawn || !foot) return;
    const step = stepOf(position, moment);
    const wind = windAt(yard.gusts, step);
    const kind = yard.kinds[site.number] ?? "FLAT";
    const { halfWidth, height } = crateSizes[kind];
    const isLetGo = hasLetGo(site.phase, pawn);
    const isIncoming = site.phase === "WAITING";
    const { x, z } = pawn;
    if (isLetGo) {
      const steps = dropLock - pawn.staggerSteps;
      const angle = -tiltOf(x - foot.x) * Math.max(0, 1 - steps / 5);
      crates.show(kind, { x, y: pawn.y - height, angle }, z);
      const lift = highestLift * Math.min(1, steps / liftSteps) ** 2;
      const place = { x, y: hookY + height + lift, z };
      const tilt = tiltOf(x - foot.x);
      hook.show(place, { halfWidth, tilt, isLoaded: false, wind, beat });
      return;
    }
    let lift = 0;
    let hookX = x - foot.x;
    if (isIncoming) {
      const left = site.swingsFrom - step - rules.hopSteps;
      // The first one already hangs over everybody while they wait.
      const [from, steps] =
        site.number === 0
          ? [firstLift, rules.waitSteps - rules.hopSteps]
          : [highestLift, arrivalSteps];
      lift = from * MathUtils.clamp(left / steps, 0, 1) ** 2;
      hookX = findHookX(site, step, wind);
    } else if (site.phase === "DONE") {
      lift = highestLift * Math.min(1, (step - site.since) / liftSteps) ** 2;
      hookX = 0;
    }
    if (lift >= highestLift) return hook.hide();
    const tilt = tiltOf(hookX);
    const bottom = hookY + lift;
    const isLoaded = site.phase !== "DONE";
    const top = {
      x: foot.x + hookX - Math.sin(tilt) * height,
      y: bottom + Math.cos(tilt) * height,
      z,
    };
    if (isLoaded) {
      crates.show(kind, { x: foot.x + hookX, y: bottom, angle: -tilt }, z);
    }
    hook.show(top, { halfWidth, tilt, isLoaded, wind, beat });
  }

  return {
    objects: [
      materials.createGroup(baker.bake(quay, { toneOf })),
      pieces.object,
      air.object,
      flying.object,
    ],
    framing: {
      center: new Vector3(0, 3, -1),
      extent: 13,
      lineScale: 1,
    },

    shotFor(moment) {
      const { phase, winners, pawns } = moment;
      const tops = feet.map(
        (_, position) => viewOf(position, moment).shape.top.y,
      );
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase === "EXPLAINING") return { ...frameStart(halfWidth), pace: 3 };
      if (phase === "RANKING" && pawn) {
        return { ...frameWinner(pawn), pace: 2.2 };
      }
      return { ...frameTowers(tops, halfWidth), pace: 2.6 };
    },

    advance(moment, seconds, isCalm) {
      beat += seconds;
      const wind = windAt(yard.gusts, moment.step);
      crates.begin();
      feet.forEach((_, position) => {
        showHook(position, showTower(position, moment), moment);
      });
      looseCrates.advance(seconds, crates, debris);
      crates.finish();
      debris.advance(seconds, wind);
      weather.advance(wind, seconds, isCalm);
    },

    groundBelow(pawn, moment) {
      const position = moment.pawns.indexOf(pawn);
      const { site, shape } = viewOf(position, moment);
      const isRiding = site.phase === "HANGING" && pawn.staggerSteps === 0;
      return isRiding ? pawn.y : shape.top.y;
    },

    performFor(position, moment) {
      const pawn = moment.pawns[position];
      if (!pawn) return undefined;
      const view = viewOf(position, moment);
      const step = stepOf(position, moment);
      const isWinner = moment.winners.includes(position);
      const isOver = moment.phase === "RANKING";
      const performance =
        isOver && isOnTower(view, pawn)
          ? ({ action: isWinner ? "CHEER" : "SULK" } as const)
          : choosePerformance(pawn, view, step);
      return { ...performance, tilt: findTilt(pawn, view, feet[position]?.x) };
    },
  };
}

/** Everything on a hook swings around where its cable hangs from. */
function tiltOf(x: number): number {
  return Math.atan(x / pivotHeight);
}

/** A page knows its own drop before the server has told anything about it. */
function hasLetGo(phase: SiteView["site"]["phase"], pawn: Pawn): boolean {
  return phase === "FALLING" || (phase === "HANGING" && pawn.staggerSteps > 0);
}

function isOnTower({ site, shape }: SiteView, pawn: Pawn): boolean {
  const isStanding = site.phase === "WAITING" || site.phase === "DONE";
  return isStanding && pawn.y < shape.top.y + 0.1;
}

/** Somebody has just lost a tower, and everybody is supposed to see it. */
const shockSteps = 40;

/** What somebody does before the ranking. */
function choosePerformance(
  pawn: Pawn,
  view: SiteView,
  step: number,
): Performance {
  const { site, shape } = view;
  const { phase, collapse } = site;
  if (hasLetGo(phase, pawn)) {
    const seconds = (dropLock - pawn.staggerSteps) / stepsPerSecond;
    return { action: "JUMP", seconds };
  }
  const left = site.swingsFrom - step;
  if (phase === "WAITING" && left < rules.hopSteps) {
    const seconds = (rules.hopSteps - left) / stepsPerSecond;
    return { action: "JUMP", seconds };
  }
  const isShocked = collapse && step - collapse.step < shockSteps;
  if (phase !== "HANGING" && !isOnTower(view, pawn)) {
    return { action: isShocked ? "FALL" : "JUMP" };
  }
  if (isShocked) return { action: "SULK" };
  // Everybody keeps their balance like on a surfboard.
  if (phase === "HANGING") return { action: "SURF" };
  const strain = Math.max(0, ...shape.strains.map(Math.abs));
  const isShaking = strain > 0.35 || Math.abs(site.tower.swaySpeed) > 0.12;
  return { action: isShaking ? "SURF" : "STAND" };
}

/** Whoever stands on something leans with it. */
function findTilt(pawn: Pawn, view: SiteView, footX = 0): number {
  const { phase } = view.site;
  if (hasLetGo(phase, pawn)) return 0;
  if (phase === "HANGING") return tiltOf(pawn.x - footX);
  return isOnTower(view, pawn) ? -view.shape.top.angle : 0;
}
