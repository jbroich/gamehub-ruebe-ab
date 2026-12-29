import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  type Chains,
  crateChain as rules,
  type GoodsKind,
  type Hands,
} from "../../../shared/minigames/crate-chain.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import {
  fallSteps,
  findArrival,
  findHands,
  listGoods,
  listLoad,
  type ShownGoods,
} from "../../minigames/crate-chain/shown-chains.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Figure } from "../figures/figure.ts";
import type { Performance } from "../figures/follow-pawn.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { findHeldPlace } from "../minigame/carrying.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { Shower, type ShowerPlan } from "../minigame/shower.ts";
import { createBall, createBlock, createCone } from "../shapes/geometries.ts";
import { ArrivalRing } from "./arrival-ring.ts";
import { goodsReach, GoodsStock } from "./goods.ts";
import { Halos, NextMark } from "./halos.ts";
import { buildLoadingYard, findWaiting } from "./loading-yard.ts";
import { Truck } from "./truck.ts";

export const fieldOfView = 32;

/** From the slides on the left to the trucks on the right, and all bows. */
export const gameShot: Shot = {
  position: [0.5, 7, 17.2],
  target: [0.5, 1.6, 0],
};
/** The explanation covers the left side, so everything else is on the right. */
const introShot: Shot = {
  position: [-6.2, 3.5, 13.4],
  target: [-2.7, 1.35, 0],
};

/** So long, each of these is to be seen before somebody waits again. */
const throwSeconds = 0.5;
/**
 * Where everybody looks, as angles: a bit to the camera, so that their faces are
 * to be seen, but with the whole body behind a throw.
 */
const headings = { waiting: -0.72, holding: 0.72, throwing: 1.15 };
/** After a throw, they look after it, and only then turn to what comes next. */
const lookAfter = { from: 0.26, until: 0.46 };
/** What the others throw is there, but it does not ask for attention. */
const quietScale = 0.78;
/** How long it takes to turn around with something in the hands. */
const turnSeconds = 0.16;
/** So many steps, something takes from the hands to its way. */
const releaseSteps = 5;
const loseSeconds = 0.6;
const missSeconds = 0.4;
/** How long before something arrives, somebody raises the hands. */
const readySteps = 24;
/** Whoever has just thrown something needs their hands by then. */
const hurriedSteps = 9;
/** So many lie on each slide. */
const waitingCount = 3;
/** After that, nobody trips over a fish anymore. */
const lyingSteps = 36;

/** Kistenkette: two chains, two slides and two trucks in front of the market. */
export function buildCrateChainScenery(
  chains: Chains,
  readOwn: () => number,
): BuildScenery {
  return (workshop) => createScenery(workshop, chains, readOwn);
}

function createScenery(
  { baker, materials, camera }: Workshop,
  chains: Chains,
  readOwn: () => number,
): Scenery {
  const yard = new Group();
  buildLoadingYard(yard, chains);
  const goodsPieces = new Pieces();
  const stock = new GoodsStock(goodsPieces);
  const pieces = new Pieces();
  const trucks = ([0, 1] as const).map(
    (team) => [team, new Truck(pieces, chains, team)] as const,
  );
  const ring = new ArrivalRing(pieces);
  const halos = new Halos(pieces);
  const nextMark = new NextMark(pieces);
  const splashes: Readonly<Record<GoodsKind, Shower>> = {
    CRATE: new Shower(pieces, breaking([board(0.34), board(0.24)])),
    MELON: new Shower(
      pieces,
      breaking([chunk(0.09, "#e5341c"), chunk(0.07, "#f0563a"), rind]),
    ),
    FISH: new Shower(
      pieces,
      breaking([chunk(0.05, "#dbe7df"), chunk(0.06, "#8fd8ea")]),
    ),
  };
  const stars = new Shower(pieces, {
    shapes: [star],
    count: 24,
    gravity: 6,
    seconds: 0.5,
    lowestY: 0,
  });
  goodsPieces.bake(baker, materials);
  pieces.bake(baker, materials);
  let beat = 0;
  /** What is in somebody's hands, by the position of whoever holds it. */
  const held = new Map<number, { joint: Bone; goods: ShownGoods }>();
  /** Where something was when it left the hands of somebody. */
  const releases = new Map<string, Vector3>();
  const seenLosses = new Set<string>();
  /** In which step the last exact catch of somebody was. */
  const seenCatches = new Map<number, number>();
  /** For how long the winner has been driving off, in seconds. */
  let gone = 0;

  /** Whoever only watches is interested in both teams. */
  function isOurs(team: 0 | 1): boolean {
    const own = readOwn();
    return own < 0 || chains.findPlace(own).team === team;
  }

  function showGoods(goods: ShownGoods): void {
    const { kind, team, id, age, isLost, holder, place } = goods;
    const joint = stock.take(kind);
    if (!joint) return;
    joint.scale.setScalar(isOurs(team) ? 1 : quietScale);
    if (holder !== undefined) held.set(holder, { joint, goods });
    if (isLost) breakGoods(`${team} ${id}`, goods);
    // Of everything else, only the pieces are left once it hits the ground.
    if (isLost && kind !== "FISH" && age > fallSteps) return hidePiece(joint);
    const lift = isLost ? goodsReach[kind] * 0.7 : 0;
    joint.position.set(place.x, place.y + lift, place.z);
    const release = releases.get(`${team} ${id}`);
    if (release && holder === undefined && !isLost && age < releaseSteps) {
      joint.position.lerpVectors(release, joint.position, age / releaseSteps);
    }
    if (goods.isGolden && holder === undefined && isOurs(team)) {
      halos.show(joint.position, beat, camera.camera.quaternion);
    }
    if (goods.isNext) nextMark.show(joint.position, camera.camera.quaternion);
    spin(joint, goods);
    if (isLost && age > lyingSteps) {
      joint.scale.setScalar(Math.max(0, 1 - (age - lyingSteps) / 12));
    }
  }

  function breakGoods(name: string, { kind, age, place }: ShownGoods): void {
    if (seenLosses.has(name) || age <= fallSteps) return;
    seenLosses.add(name);
    // Whoever opens the page later does not get everything at once.
    if (age > 2 * fallSteps) return;
    const at = { x: place.x, y: place.y + 0.2, z: place.z };
    splashes[kind].burst(at, { count: 9, spread: 2, rise: 3.4 });
  }

  function spin(joint: Bone, { kind, age, isLost, id }: ShownGoods): void {
    if (isLost && kind === "FISH") {
      // It is not as dead as everybody thought.
      const flop = age < lyingSteps ? Math.sin(age * 0.9) * 0.5 : 0;
      joint.rotation.set(Math.PI / 2, 0, flop + id);
    } else if (kind === "FISH") {
      joint.rotation.set(age * 0.12, 0, -age * 0.38);
    } else if (kind === "MELON") joint.rotation.set(0, 0, -age * 0.3);
    else joint.rotation.set(0, age * 0.03, -age * 0.075);
  }

  function showArrival(moment: Moment): void {
    const own = readOwn();
    ring.hide();
    if (own < 0 || moment.phase !== "PLAYING") return;
    const arrival = findArrival(chains, own, own, moment);
    if (!arrival) return;
    const { team, place } = chains.findPlace(own);
    const { x, y, z } = chains.findEnd(team, place);
    // In front of everything, because this is what the player waits for.
    ring.show(arrival, [x, y + 0.1, z + 0.6], camera.camera.quaternion);
  }

  /** Stars for everybody who has caught something exactly. */
  function praise(moment: Moment): void {
    moment.pawns.forEach(({ x, y, z }, position) => {
      if (!isOurs(chains.findPlace(position).team)) return;
      const { hands } = findHands(chains, position, readOwn(), moment);
      const { latest } = hands;
      if (latest?.what !== "PERFECT") return;
      if (seenCatches.get(position) === latest.step) return;
      seenCatches.set(position, latest.step);
      const at = { x: x - 0.3, y: y + 1.1, z: z + 0.5 };
      stars.burst(at, { count: 6, spread: 2.2, rise: 2.4 });
    });
  }

  const hand = new Vector3();

  /** Between both hands, and a bit further away from the belly. */
  function carry(
    figure: Figure,
    joint: Bone,
    { team, id, kind, age, place, isGolden }: ShownGoods,
  ): void {
    const { heading } = figure;
    findHeldPlace(figure, hand);
    // The arms need a moment to get where the thing already is.
    const share = Math.min(1, age / 4);
    joint.position.set(
      MathUtils.lerp(place.x, hand.x, share),
      MathUtils.lerp(place.y, hand.y, share),
      MathUtils.lerp(place.z, hand.z, share),
    );
    if (kind === "FISH") {
      // Wilder and wilder, until it is above the hands and out of them.
      const panic = Math.min(1, age / rules.goods.FISH.longestHold);
      const wriggle = Math.sin(beat * 34) * (0.3 + 0.5 * panic);
      joint.position.y += 0.34 * panic * panic;
      joint.rotation.set(0, heading + wriggle, 0.25 + wriggle);
    } else joint.rotation.set(0, heading, 0);
    if (isGolden && isOurs(team)) {
      halos.show(joint.position, beat, camera.camera.quaternion);
    }
    const name = `${team} ${id}`;
    releases.set(
      name,
      (releases.get(name) ?? new Vector3()).copy(joint.position),
    );
  }

  /** From whoever throws something to whoever gets it, without a jump. */
  function findHeading({ holds, latest }: Hands, step: number): number {
    const { waiting, holding, throwing } = headings;
    if (holds) {
      const since = (step - holds.since) / stepsPerSecond;
      const share = MathUtils.smoothstep(since, 0, turnSeconds);
      return MathUtils.lerp(waiting, holding, share);
    }
    if (latest?.what !== "THROW") return waiting;
    const seconds = (step - latest.step) / stepsPerSecond;
    const windUp = MathUtils.smoothstep(seconds, 0, 0.1);
    const share = MathUtils.smoothstep(
      seconds,
      lookAfter.from,
      lookAfter.until,
    );
    const aim = MathUtils.lerp(holding, throwing, windUp);
    return MathUtils.lerp(aim, waiting, share);
  }

  return {
    objects: [
      materials.createGroup(baker.bake(yard)),
      goodsPieces.object,
      pieces.object,
    ],
    framing: { center: new Vector3(0, 0.5, 0), extent: 11, lineScale: 1.05 },
    turnToCamera: 0.85,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winners stand on the right.
      const distance = 6.8 + 1.8 * chains.length;
      return {
        position: [-2.1, pawn.y + 0.27 * distance, pawn.z + distance],
        target: [-2.6, pawn.y + 1.1, pawn.z],
        pace: 2.4,
      };
    },

    performFor(position, moment): Performance | undefined {
      const { phase } = moment;
      if (phase === "EXPLAINING" || phase === "RANKING") return undefined;
      const own = readOwn();
      const { hands, step } = findHands(chains, position, own, moment);
      const { holds, latest } = hands;
      const seconds = latest ? (step - latest.step) / stepsPerSecond : Infinity;
      const heading = findHeading(hands, step);
      const arrival = findArrival(chains, position, own, moment);
      // The next one may already be there before the arms are down again.
      const isNext = arrival !== undefined && arrival.remaining < hurriedSteps;
      const isTurned = seconds >= lookAfter.until;
      if (
        latest?.what === "THROW" &&
        seconds < throwSeconds &&
        !(isNext && isTurned)
      ) {
        return { action: "THROW", seconds, heading };
      }
      if (latest?.what === "LOSE" && seconds < loseSeconds) {
        return { action: "SHOCK", seconds, heading };
      }
      // Whoever grabs at nothing does so with their whole weight.
      if (latest?.what === "MISS" && seconds < missSeconds) {
        return { action: "SHOVE", seconds, heading };
      }
      if (holds) {
        return { action: step >= holds.since ? "CARRY" : "READY", heading };
      }
      const isReady = arrival !== undefined && arrival.remaining < readySteps;
      return isReady
        ? { action: "READY", heading }
        : { action: "STAND", heading };
    },

    advance(moment, seconds, isCalm) {
      const { phase, seenStep, winners } = moment;
      beat += isCalm ? 0 : seconds;
      stock.putAllBack();
      halos.hideAll();
      nextMark.hide();
      held.clear();
      // Afterwards, everybody needs their hands to cheer or to complain.
      const isOver = phase === "RANKING";
      const shown = isOver ? [] : listGoods(chains, moment, readOwn());
      for (const goods of shown) showGoods(goods);
      const isDraw = winners.length === chains.figureCount;
      const [winner] = winners;
      const isDriving = phase === "RANKING" && !isDraw && winner !== undefined;
      gone = isDriving ? gone + seconds : 0;
      for (const [team, truck] of trucks) {
        const hasWon = isDriving && chains.findPlace(winner).team === team;
        truck.show(stock, listLoad(chains, team, moment), {
          // Whoever is full does not wait for the last crate to be tied down.
          gone: hasWon ? MathUtils.clamp(gone - 0.6, 0, 4) : 0,
          seconds,
        });
        const waiting = chains.listWaiting(
          chains.stateAt(seenStep)[team],
          waitingCount,
        );
        waiting.forEach((kind, index) => {
          const joint = stock.take(kind);
          joint?.position.set(...findWaiting(chains, team, index));
          joint?.rotation.set(0, 0, -0.55);
        });
      }
      showArrival(moment);
      praise(moment);
      for (const shower of [...Object.values(splashes), stars]) {
        shower.advance(seconds);
      }
    },

    dress(figure, position) {
      const entry = held.get(position);
      if (entry) carry(figure, entry.joint, entry.goods);
    },
  };
}

/** What is left of something that was dropped. */
function breaking(shapes: ShowerPlan["shapes"]): ShowerPlan {
  return { shapes, count: 27, gravity: 13, seconds: 1.1, lowestY: 0 };
}

function board(length: number) {
  return (piece: Thing) => {
    addPart(piece, createBlock(length, 0.1, 0.04), cel(palette.plank));
  };
}

function chunk(size: number, color: string) {
  return (piece: Thing) => {
    addPart(piece, createBall(size, 8, 6), cel(color));
  };
}

function rind(piece: Thing): void {
  addPart(piece, createBlock(0.2, 0.12, 0.04), cel("#5d8f30"));
}

function star(piece: Thing): void {
  for (const turn of [0, 1]) {
    const spike = createCone(0.09, 0.17, 4);
    const place = [0, turn ? -0.06 : 0.06, 0] as const;
    const part = addPart(piece, spike, flat(palette.acid), place);
    part.rotation.x = turn * Math.PI;
  }
}
