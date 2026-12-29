import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  type BulkyWasteDetails,
  bulkyWaste as rules,
  type Drop,
  type DropKind,
  findFlatSteps,
  findWindows,
  findYard,
  isJunk,
  type JunkKind,
  type Loose,
} from "../../../shared/minigames/bulky-waste.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Courtyard } from "../../minigames/bulky-waste/bulky-waste.ts";
import {
  heave,
  isVisible,
  poseLoose,
  poseThrow,
  sill,
} from "../../minigames/bulky-waste/flight.ts";
import type { Moment } from "../../minigames/moment.ts";
import { actionOf, followPawn } from "../figures/follow-pawn.ts";
import type { Figure } from "../figures/figure.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { stopTumbling, tumble } from "../minigame/tumble.ts";
import { Baskets } from "./baskets.ts";
import {
  buildArms,
  buildCourtyard,
  buildFrame,
  buildNeighbor,
  buildWreck,
  shoulders,
} from "./courtyard.ts";
import { Marks } from "./marks.ts";
import { builders } from "./things.ts";

export const fieldOfView = 34;

/** So many of each kind can be seen at once. */
const pools: Readonly<Record<DropKind, number>> = {
  RADIO: 8,
  GNOME: 8,
  LAMP: 8,
  TOOTH: 5,
  FRIDGE: 4,
  PIANO: 4,
  TUB: 4,
  DIAPERS: 4,
  WARDROBE: 1,
};
/** How much the picture shakes, in meters. */
const weights: Readonly<Record<JunkKind, number>> = {
  DIAPERS: 0.025,
  FRIDGE: 0.06,
  TUB: 0.05,
  PIANO: 0.09,
  WARDROBE: 0.2,
};
/** Caught things fly into the basket for so long, in steps. */
const catchSteps = 7;
/** How flat somebody is below a piano, and how long it takes to get up. */
const flatness = { thick: 0.4, wide: 1.12, riseSteps: 9 } as const;
/** Of whoever lies there, from the middle of the junk. In meters. */
const bootsAhead = 0.3;
/** Nobody may be somewhere else than the rules say by more than this. */
const longestSlip = 0.65;
/** How high junk lies on top of somebody. */
const cushion = 0.34;
/** Nothing that does not fit through a window stops anybody in this house. */
const oversized: readonly DropKind[] = ["PIANO", "TUB", "WARDROBE"];
/** How far whoever throws leans out, and how much further after that. */
const lean = { holding: 0.16, throwing: 0.62 } as const;
/** How the arms are turned: up below the thing, and after it. */
const reach = { holding: 0.2, throwing: 1.75 } as const;

interface Bed {
  /** From where the rules say to where it looks right. */
  readonly x: number;
  readonly z: number;
}

/** The whole yard, and whoever throws something, with whatever they lift. */
export function createGameShot(figureCount: number): Shot {
  const extra = findYard(figureCount).halfWidth - 5.7;
  return {
    position: [0, 7.6 + 0.77 * extra, 14.6 + 1.4 * extra],
    target: [0, 1.2 + 0.2 * extra, -0.5],
  };
}

/** Sperrmüll: a backyard on the only evening of the year when it is loved. */
export function buildBulkyWasteScenery(yard: Courtyard): BuildScenery {
  return (workshop) => createScenery(workshop, yard);
}

function createScenery(workshop: Workshop, yard: Courtyard): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { figureCount } = yard.details;
  const { halfWidth, halfDepth } = findYard(figureCount);
  const plan = new Group();
  buildCourtyard(plan, figureCount);
  // Everything on the ground is drawn before whatever stands on it.
  const signs = new Pieces();
  const marks = new Marks(signs);
  signs.bake(baker, materials);
  const pieces = new Pieces();
  const things = new Things(pieces);
  const baskets = new Baskets(pieces, cast);
  const windows = findWindows(figureCount);
  const neighbors = windows.map((_, index) => ({
    body: pieces.add((piece) => buildNeighbor(piece, index)),
    arms: pieces.add((piece) => buildArms(piece, index)),
    frame: pieces.add(buildFrame),
    wreck: pieces.add(buildWreck),
  }));
  /** Through which windows something has gone that was too large for it. */
  const broken = new Set<number>();
  const splinters = new Debris(pieces, {
    shapes: [
      chip(0.34, 0.12, "#a86f36", 0.05),
      chip(0.16, 0.2, "#efe4c8", 0.04),
      chip(0.22, 0.14, "#5a4f68", 0.05),
      chip(0.12, 0.1, "#f4d01c", 0.04),
    ],
    count: 32,
    life: 0.9,
    gravity: 13,
  });
  const dust = new Debris(pieces, {
    shapes: [cloud(0.24, "#cfc4bc"), cloud(0.19, "#b9aeac")],
    count: 14,
    life: 0.6,
    gravity: -0.8,
    size: [0.6, 1.7],
    spin: 0.1,
  });
  pieces.bake(baker, materials);
  const gameShot = createGameShot(figureCount);
  const tale = new Tale();
  /** The size of everybody before anything flattens them. */
  const sizes = new WeakMap<Figure, number>();
  const place = new Vector3();
  /** How everybody lies who does. */
  const beds: (Bed | undefined)[] = cast.map(() => undefined);
  let time = 0;
  let elapsed = 0;

  function showNeighbors({ drops }: BulkyWasteDetails, step: number): void {
    neighbors.forEach(({ body, arms, frame, wreck }, index) => {
      const own = drops.filter(
        ({ window, thrownAt }) => window === index && thrownAt <= step,
      );
      for (const { id, kind, thrownAt } of own) {
        if (!oversized.includes(kind)) continue;
        broken.add(index);
        const isFresh = step - thrownAt < heave.letsGo;
        if (tale.isNew(`wrecked ${id}`, isFresh)) breakThrough(index);
      }
      const x = windows[index] ?? 0;
      const z = -halfDepth - sill.behind;
      const isBroken = broken.has(index);
      frame.position.set(x, sill.height, z);
      wreck.position.set(x, sill.height, z);
      frame.scale.setScalar(isBroken ? 0 : 1);
      wreck.scale.setScalar(isBroken ? 1 : 0);

      const thrownAt = own.at(-1)?.thrownAt ?? -Infinity;
      const since = step - thrownAt;
      if (since >= heave.gone) {
        hidePiece(body);
        return hidePiece(arms);
      }
      const { smoothstep, lerp } = MathUtils;
      const up = smoothstep(since, -2, heave.lifted);
      const back = smoothstep(since, heave.gone - 9, heave.gone);
      const swing = smoothstep(since, heave.letsGo - 1, heave.letsGo + 4);
      const share = up * (1 - back);
      const bend = lerp(lean.holding, lean.throwing, swing) * share;
      body.scale.setScalar(1);
      arms.scale.setScalar(1);
      // From the hips up, in the middle of the hole and in front of the curtains.
      body.position.set(x, sill.height - 1.3 * (1 - share), z - 0.02);
      body.rotation.set(bend, 0, 0);
      const { up: high } = shoulders;
      arms.position.set(
        x,
        body.position.y + high * Math.cos(bend),
        body.position.z + high * Math.sin(bend),
      );
      arms.rotation.x = lerp(reach.holding, reach.throwing, swing);
    });
  }

  /** The wall gives in, and the frame comes along. */
  function breakThrough(index: number): void {
    const x = windows[index] ?? 0;
    const z = -halfDepth - sill.behind + 0.5;
    for (const [side, up] of [
      [-0.7, 1.2],
      [0.7, 0.9],
      [0, 1.8],
    ] as const) {
      const place = [x + side, sill.height + up, z] as const;
      splinters.burst(place, 6, [side * 2.4, 2.2, 2.4], 2.2);
      dust.burst(place, 2, [side, 0.6, 0.8], 1.2);
    }
    camera.shake(0.05);
  }

  /** More or less below the middle, with the boots looking out at the front. */
  function findBed({ x, z }: Pawn, step: number): Bed {
    const [closest] = yard.details.drops
      .filter(({ kind, landsAt }) => isJunk(kind) && landsAt <= step + 1)
      .map((drop) => ({ x: x - drop.x, z: z - drop.z, at: drop.landsAt }))
      .filter((way) => Math.hypot(way.x, way.z) < 3.5)
      .toSorted((one, other) => other.at - one.at);
    if (!closest) return { x: 0, z: 0 };
    const missing = Math.max(0, bootsAhead - closest.z);
    return {
      x: MathUtils.clamp(-0.5 * closest.x, -longestSlip, longestSlip),
      z: Math.min(longestSlip, missing),
    };
  }

  /** Whether somebody lies below the place where junk has just landed. */
  function findCushion(drop: Drop, pawns: readonly Pawn[]): number {
    const isSoft = pawns.some((pawn) => {
      const distance = Math.hypot(pawn.x - drop.x, pawn.z - drop.z);
      return findFlatSteps(pawn) > flatness.riseSteps && distance < 1.3;
    });
    return isSoft ? cushion : 0;
  }

  function showDrop(drop: Drop, { step, pawns }: Moment): void {
    const { id, kind, landsAt, taken } = drop;
    if (!isJunk(kind) && taken) {
      const since = tale.stepsSince(`taken ${id}`, step, taken.step);
      if (since < catchSteps) flyHome(drop, taken.by, since / catchSteps);
      return;
    }
    const isBroken = step >= landsAt && !isVisible(drop, step);
    if (isBroken && tale.isNew(`broken ${id}`, step - landsAt < 45)) {
      const count = isJunk(kind) ? 11 : 5;
      const [y, speed] = isJunk(kind) ? [0.8, 3.6] : [0.4, 2.4];
      splinters.burst([drop.x, y, drop.z], count, [0, speed, 0.4], 2.6);
      if (isJunk(kind)) dust.burst([drop.x, 0.5, drop.z], 3, [0, 0.8, 0], 1.6);
    }
    if (!isVisible(drop, step)) return;
    const pose = poseThrow(drop, step, figureCount);
    const joint = things.take(kind);
    if (!joint) return;
    const since = step - landsAt;
    const rest = since >= 0 && isJunk(kind) ? findCushion(drop, pawns) : 0;
    // Bounces once if it is light, and only trembles if it is not.
    const bounce =
      since >= 0 && !isJunk(kind)
        ? 0.45 * Math.abs(Math.sin(since * 0.5)) * Math.exp(-since / 5)
        : 0;
    joint.position.set(pose.x, pose.y + rest + bounce, pose.z);
    const turn = 2 * Math.PI * pose.spin;
    const tilt = rest > 0 ? 0.12 : 0;
    const facing = ((id * 0.7) % 1) * 0.7 - 0.35;
    if (isJunk(kind)) joint.rotation.set(turn, facing, tilt, "YXZ");
    else joint.rotation.set(turn * 0.5, facing, turn, "YXZ");
    const squash = since >= 0 ? 0.24 * Math.exp(-since / 3) : 0;
    joint.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
    const isFresh = since >= 0 && isJunk(kind);
    if (isFresh && tale.isNew(`landed ${id}`, since < 15)) land(drop, kind);
  }

  function land({ x, z }: Drop, kind: JunkKind): void {
    camera.shake(weights[kind]);
    const isHuge = kind === "WARDROBE";
    dust.burst([x, 0.25, z], isHuge ? 12 : 5, [0, 0.6, 0.3], isHuge ? 4 : 2.2);
    splinters.burst([x, 0.5, z], isHuge ? 22 : 5, [0, 3.4, 0.5], 2.8);
  }

  /** From where it was caught into the basket of whoever did. */
  function flyHome(
    { kind, x, z }: Pick<Drop, "kind" | "x" | "z">,
    by: number,
    share: number,
  ): void {
    const joint = things.take(kind);
    if (!joint) return;
    baskets.findOpening(by, place);
    const up = 1.1 * Math.sin(Math.PI * share);
    joint.position.set(
      x + (place.x - x) * share,
      (place.y + 0.2) * share + up,
      z + (place.z - z) * share,
    );
    joint.rotation.set(0, share * 5, 0);
    joint.scale.setScalar(1 - 0.55 * share);
  }

  function showLoose(details: BulkyWasteDetails, moment: Moment): void {
    const { step, pawns } = moment;
    for (const thing of details.loose) {
      const since = tale.stepsSince(`loose ${thing.id}`, step, thing.step);
      const joint = things.take(thing.kind);
      if (!joint) continue;
      const { x, y, z, spin, share } = poseLoose(thing, since);
      const hop = share < 1 ? 0 : 0.09 * Math.abs(Math.sin(step * 0.16));
      joint.position.set(x, y + hop, z);
      joint.rotation.set(spin * 2 * Math.PI, thing.id * 1.3, 0);
      joint.scale.setScalar(0.92);
    }
    for (const gone of tale.findGone(details.loose, step)) {
      const [taker] = pawns
        .map((pawn, position) => ({
          position,
          distance: Math.hypot(pawn.x - gone.x, pawn.z - gone.z),
        }))
        .toSorted((one, other) => one.distance - other.distance);
      if (taker) flyHome(gone, taker.position, gone.share);
    }
  }

  return {
    objects: [
      materials.createGroup(baker.bake(plan)),
      signs.object,
      pieces.object,
    ],
    framing: {
      center: new Vector3(0, 0, -0.5),
      extent: halfWidth + 5.5,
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
          position: [winner.x - 0.8, 3, winner.z + 7.6],
          target: [winner.x - 1.6, 1.1, winner.z],
          pace: 2.8,
        };
      }
      return { ...gameShot, pace: 2.4 };
    },

    /** Lies on the back below whatever it was, and gets up with a jump. */
    direct(figure, position, { pawns, phase, step }) {
      const size = sizes.get(figure) ?? figure.object.scale.x;
      sizes.set(figure, size);
      figure.object.scale.setScalar(size);
      stopTumbling(figure);
      const pawn = pawns[position];
      if (!pawn || phase === "RANKING") return false;
      const flatSteps = findFlatSteps(pawn);
      if (flatSteps === 0) {
        beds[position] = undefined;
        const action = actionOf(pawn);
        if (action === "STAGGER" || action === "SHOVE") return false;
        followPawn(figure, pawn, 0, "BALANCE");
        return true;
      }
      followPawn(figure, pawn, 0, "SHOCK", 0.12);
      const lying = Math.min(1, flatSteps / flatness.riseSteps);
      const thick = 1 - (1 - flatness.thick) * lying;
      const wide = 1 + (flatness.wide - 1) * lying;
      figure.object.scale.set(size * wide, size * wide, size * thick);
      const bed = (beds[position] ??= findBed(pawn, step));
      place.set(
        pawn.x + bed.x * lying,
        0.85 - 0.67 * lying + 0.28 * Math.sin(Math.PI * lying),
        pawn.z + bed.z * lying,
      );
      tumble(figure, place, 0, (-lying * Math.PI) / 2);
      return true;
    },

    advance(moment, seconds, isCalm) {
      elapsed = seconds;
      time += isCalm ? 0 : seconds;
      const { details } = yard;
      const isRunning = moment.phase === "PLAYING";
      things.begin();
      marks.show(isRunning ? details : { ...details, drops: [] }, moment.step);
      showNeighbors(details, moment.step);
      for (const drop of details.drops) showDrop(drop, moment);
      showLoose(details, moment);
      things.end();
      splinters.advance(seconds);
      dust.advance(seconds);
    },

    dress(figure, position, { pawns, phase }) {
      const pawn = pawns[position];
      if (!pawn) return;
      const points = yard.details.points[position] ?? 0;
      const shown = phase === "RANKING" ? { ...pawn, velocityX: 0 } : pawn;
      baskets.show(position, figure, shown, { points, time, seconds: elapsed });
    },

    raiseTag: (position, { pawns, phase }) =>
      findFlatSteps(pawns[position]) > 0 || phase === "RANKING" ? 0 : 0.62,
  };
}

/** Hands out one thing after the other, and hides whatever nobody needs. */
class Things {
  readonly #pools: ReadonlyMap<DropKind, readonly Bone[]>;
  readonly #used = new Map<DropKind, number>();

  constructor(pieces: Pieces) {
    this.#pools = new Map(
      (Object.keys(pools) as DropKind[]).map((kind) => [
        kind,
        Array.from({ length: pools[kind] }, () => pieces.add(builders[kind])),
      ]),
    );
  }

  begin(): void {
    this.#used.clear();
  }

  take(kind: DropKind): Bone | undefined {
    const number = this.#used.get(kind) ?? 0;
    this.#used.set(kind, number + 1);
    return this.#pools.get(kind)?.[number];
  }

  end(): void {
    for (const [kind, joints] of this.#pools) {
      joints.slice(this.#used.get(kind) ?? 0).forEach(hidePiece);
    }
  }
}

interface Gone extends Loose {
  /** How much of the way into the basket is over. */
  readonly share: number;
}

/**
 * Remembers what was already shown. News arrive a bit late, so whatever begins
 * with them begins when this page hears of it.
 */
class Tale {
  readonly #told = new Set<string>();
  readonly #startedAt = new Map<string, number>();
  #loose = new Map<number, Loose>();
  #gone: { thing: Loose; step: number }[] = [];

  /** Only true once, and never for what is `false` when it is first heard of. */
  isNew(news: string, isRecent: boolean): boolean {
    if (this.#told.has(news)) return false;
    this.#told.add(news);
    return isRecent;
  }

  stepsSince(news: string, step: number, happenedAt: number): number {
    const known = this.#startedAt.get(news);
    if (known !== undefined) return step - known;
    // Whoever has just opened the page has missed it.
    const isOld = step - happenedAt > rules.restSteps;
    const start = isOld ? happenedAt : step;
    this.#startedAt.set(news, start);
    return step - start;
  }

  /** Whatever has just been picked up. */
  findGone(loose: readonly Loose[], step: number): Gone[] {
    const now = new Map(loose.map((thing) => [thing.id, thing]));
    for (const [id, thing] of this.#loose) {
      if (!now.has(id)) this.#gone.push({ thing, step });
    }
    this.#loose = now;
    this.#gone = this.#gone.filter((one) => step - one.step < catchSteps);
    return this.#gone.map(({ thing, step: since }) => ({
      ...thing,
      share: (step - since) / catchSteps,
    }));
  }
}
