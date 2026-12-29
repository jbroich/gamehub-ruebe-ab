import { Group, MathUtils, Vector3 } from "three";
import {
  scrapMagnet as rules,
  type Magnet,
  type Piece,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import {
  arrivalSteps,
  isPulledAt,
  listScrap,
} from "../../minigames/scrap-magnet/shown-yard.ts";
import type { Figure } from "../figures/figure.ts";
import type { Performance } from "../figures/follow-pawn.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Shower } from "../minigame/shower.ts";
import { createBall, createBlock, createCone } from "../shapes/geometries.ts";
import { Bolts, Crane } from "./crane.ts";
import { findPressMouth, Press, pressSides, throwSteps } from "./press.ts";
import { ScrapStock } from "./scrap.ts";
import { buildWreckYard, wreckTone } from "./wreck-yard.ts";

export const fieldOfView = 32;

/** From one press to the other one. A larger yard is further away. */
export function createGameShot({ plan }: Scrapyard): Shot {
  const distance = plan.halfWidth / 6.6;
  return {
    position: [0, 0.4 + 9.9 * distance, 16.2 * distance],
    target: [0, 0.95, 0],
  };
}

/** The explanation covers the left side, so everything is a bit to the right. */
function createIntroShot({ plan }: Scrapyard): Shot {
  const distance = plan.halfWidth / 6.6;
  return {
    position: [-7.6 * distance, 7.2 * distance, 19.4 * distance],
    target: [-4 * distance, 1.3, 0],
  };
}

/** From one piece on somebody's head to the next one on top of it. */
const stackDistance = 0.36;
/** Large enough that everybody sees who has how many. */
const carriedSize = 1.3;
/** So long, a piece needs from the ground up to the magnet. */
const liftSteps = 6;

/** Somebody has thrown something into a press, and where it came from. */
interface Delivery {
  readonly step: number;
  readonly side: number;
  readonly load: readonly Piece[];
  readonly from: Vector3;
}

/** Schrottmagnet: a yard full of scrap with a crane above it. */
export function buildScrapMagnetScenery(yard: Scrapyard): BuildScenery {
  return (workshop) => createScenery(workshop, yard);
}

function createScenery(
  { baker, materials, camera }: Workshop,
  yard: Scrapyard,
): Scenery {
  const { plan } = yard;
  const toneOf = emphasizeField(baker, {
    isInField: ({ x, z }) =>
      Math.abs(x) <= plan.halfWidth + 0.6 &&
      Math.abs(z) <= plan.halfDepth + 0.6,
    surroundings: wreckTone,
  });
  const ground = new Group();
  buildWreckYard(ground, yard);
  const pieces = new Pieces();
  const flying = new Pieces();
  const stock = new ScrapStock(pieces);
  const crane = new Crane(pieces, yard);
  const presses = pressSides.map(
    (side) => [side, new Press(flying, plan, side)] as const,
  );
  const bolts = new Bolts(flying, 8);
  const sparks = new Shower(flying, {
    shapes: [spark(palette.acid), spark(palette.neonBlue)],
    count: 40,
    gravity: 9,
    seconds: 0.55,
    lowestY: 0,
  });
  const dust = new Shower(flying, {
    shapes: [puff(0.2, "#d8b78e"), puff(0.14, "#c49c72")],
    count: 36,
    gravity: -1,
    seconds: 0.7,
    lowestY: -0.2,
  });
  const splinters = new Shower(flying, {
    shapes: [plate("#8fa3a8"), plate("#c97a3c"), plate(palette.blue)],
    count: 24,
    gravity: 13,
    seconds: 0.9,
    lowestY: 0,
  });
  pieces.bake(baker, materials, toneOf);
  flying.bake(baker, materials);

  const gameShot = createGameShot(yard);
  const introShot = createIntroShot(yard);
  const deliveries = new Map<number, Delivery>();
  /** Where the stack of somebody begins. */
  const crowns = new Map<number, Vector3>();
  /** Who was hanging or falling in the last frame. */
  const wasUp = new Set<number>();
  /** By side, in which step somebody has thrown something in. */
  const latestSlams = new Map<number, number>();
  const place = new Vector3();
  const other = new Vector3();

  function showScrap(moment: Moment): void {
    for (const scrap of listScrap(yard, moment)) {
      const { kind, x, z, age, id, isDropped } = scrap;
      const joint = stock.take(kind);
      if (!joint) continue;
      const missing = Math.max(0, -age);
      // Over the fence, or only down from the magnet.
      const height = isDropped
        ? rules.hoverHeight * (missing / rules.scrapFall)
        : 5 * (missing / arrivalSteps);
      joint.position.set(x, 0.13 + height, z);
      joint.rotation.set(missing * 0.4, id * 1.3, missing * 0.25);
      if (kind === "CAN") joint.position.y += 0.08;
      joint.scale.setScalar(1.15);
    }
  }

  /** Everything that sticks to the magnet, besides figures. */
  function showStuck({ step }: Moment): void {
    for (const { kind, id, x, z, since } of yard.stateAt(step).stuck) {
      const joint = stock.take(kind);
      if (!joint) continue;
      const share = Math.min(1, (step - since) / liftSteps);
      crane.placeBelow(place.set(x, -0.1 - (id % 3) * 0.1, z));
      place.y = MathUtils.lerp(0.3, place.y, share);
      joint.position.copy(place);
      joint.rotation.set(id, id * 2, id * 0.7);
      joint.scale.setScalar(1.15);
    }
  }

  /** From somebody's head into the press. */
  function showDeliveries({ step, pawns }: Moment): void {
    for (const position of pawns.keys()) {
      const latest = yard.findLatestDeliveryOf(position, step);
      if (latest && deliveries.get(position)?.step !== latest.step) {
        const mouth = new Vector3(...findPressMouth(plan, latest.side));
        deliveries.set(position, {
          step: latest.step,
          side: latest.side,
          load: yard.stateAt(latest.step - 1).loads[position] ?? [],
          from: crowns.get(position)?.clone() ?? mouth,
        });
      }
    }
    for (const [position, { step: since, side, load, from }] of deliveries) {
      const age = step - since;
      // Whoever goes back in time has not thrown anything yet.
      if (age < 0) deliveries.delete(position);
      if (age < 0 || age >= throwSteps) continue;
      const share = age / throwSteps;
      load.forEach(({ kind }, index) => {
        const joint = stock.take(kind);
        if (!joint) return;
        const [x, y, z] = findPressMouth(plan, side);
        joint.position.set(
          MathUtils.lerp(from.x, x, share),
          MathUtils.lerp(from.y + index * stackDistance, y, share) +
            2.6 * share * (1 - share),
          MathUtils.lerp(from.z, z + (index - 1) * 0.4, share),
        );
        joint.rotation.set(share * 4, index, share * 6);
        joint.scale.setScalar(carriedSize);
      });
    }
  }

  function showPresses({ step }: Moment, isCalm: boolean): void {
    const pressed = Math.min(plan.target, yard.stateAt(step).pressed);
    for (const [side, press] of presses) {
      const latest = yard.findLatestDeliveryTo(side, step)?.step;
      const isDown = press.show({
        pressed,
        made: yard.countDeliveriesTo(side, step),
        age: latest === undefined ? Infinity : step - latest,
      });
      if (!isDown || latest === undefined) continue;
      if (latestSlams.get(side) === latest) continue;
      latestSlams.set(side, latest);
      const [x, y, z] = findPressMouth(plan, side);
      const front = x - side * 0.6;
      splinters.burst({ x: front, y: y + 0.4, z }, burstOf(10, 2.6, 4));
      dust.burst({ x: front, y, z }, burstOf(10, 1.8, 0.8));
      if (!isCalm) camera.shake(0.05);
    }
  }

  /** Sparks for whoever arrives up there, and dust for whoever lands. */
  function showImpacts({ pawns }: Moment, isCalm: boolean): void {
    pawns.forEach(({ x, y, z, ride }, position) => {
      if (yard.isOperator(position)) return;
      const isUp = ride !== undefined && y >= rules.hoverHeight - 0.4;
      const wasThere = wasUp.has(position);
      if (isUp && !wasThere) {
        wasUp.add(position);
        sparks.burst({ x, y, z: z + 0.3 }, burstOf(14, 3, 1.6));
        if (!isCalm) camera.shake(0.045);
      } else if (y <= 0 && wasThere) {
        wasUp.delete(position);
        dust.burst({ x, y: 0.15, z }, burstOf(9, 2.2, 0.6));
      }
    });
  }

  /** From the metal on somebody's head up to the magnet. */
  function showBolts(moment: Moment, magnet: Magnet): void {
    bolts.hideAll();
    if (moment.phase !== "PLAYING" || !magnet.isPulling) return;
    for (const position of moment.pawns.keys()) {
      const crown = crowns.get(position);
      if (!crown || !isPulledAt(yard, position, moment)) continue;
      place.copy(crown).setY(crown.y + 0.5);
      other.set(magnet.x, magnet.y, magnet.z);
      other.x += Math.sign(crown.x - magnet.x) * 0.7;
      bolts.show(place, other, moment.step + position);
    }
  }

  /** Upside down, as long as the boots are up there. */
  function findTilt(position: number, { y }: Pawn): number {
    const share = MathUtils.clamp(y / (rules.hoverHeight - 0.25), 0, 1);
    return Math.PI * share * (position % 2 ? 1 : -1);
  }

  /** Everybody leans against what pulls at their metal. */
  function findLean(position: number, moment: Moment): number {
    const pawn = moment.pawns[position];
    if (!pawn || !isPulledAt(yard, position, moment)) return 0;
    const magnet = yard.findMagnet(moment.pawns);
    if (!magnet.isPulling) return 0;
    return MathUtils.clamp((pawn.x - magnet.x) * 0.22, -0.3, 0.3);
  }

  return {
    objects: [
      materials.createGroup(baker.bake(ground, { toneOf })),
      pieces.object,
      flying.object,
    ],
    framing: {
      center: new Vector3(0, 0.5, 0),
      extent: 12 * (plan.halfWidth / 6.6),
      lineScale: 1.05,
    },
    turnToCamera: 0.6,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...gameShot, pace: 2.6 };
      return { ...findFinaleShot(pawn), pace: 2.4 };
    },

    performFor(position, moment): Performance | undefined {
      const { phase, pawns, winners, step } = moment;
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (yard.isOperator(position)) {
        if (phase === "RANKING") {
          return { action: winners.includes(position) ? "CHEER" : "SULK" };
        }
        // The one with the switch holds on to it.
        const isOn = yard.findMagnet(pawns).onSteps > 0;
        const isSwitching = isOn && yard.hasSwitch(position);
        return { action: isSwitching ? "BRACE" : "SURF" };
      }
      if (pawn.y > 0.05) {
        const tilt = findTilt(position, pawn);
        return { action: "FALL", tilt, heading: 0 };
      }
      if (pawn.staggerSteps > 0) return { action: "SULK" };
      if (phase !== "PLAYING") return undefined;
      const count = yard.stateAt(step).loads[position]?.length ?? 0;
      if (count === 0) return undefined;
      return { action: "BALANCE", tilt: findLean(position, moment) };
    },

    /** The ring of an operator is up there with them. */
    groundBelow: (pawn) => (pawn.ride?.gauges.length ? pawn.y : 0),

    advance(moment, seconds, isCalm) {
      stock.putAllBack();
      const magnet = yard.findMagnet(moment.pawns);
      const driver = moment.pawns[0];
      const speed = {
        x: driver?.velocityX ?? 0,
        z: driver?.velocityZ ?? 0,
      };
      // Once it is over, nothing hangs in the air anymore.
      const isOver = moment.phase === "RANKING";
      const shown = isOver
        ? { ...magnet, onSteps: 0, isPulling: false, isDrained: false }
        : magnet;
      crane.show(shown, speed, moment.step, isCalm ? 0 : seconds);
      showScrap(moment);
      showStuck(moment);
      showDeliveries(moment);
      showPresses(moment, isCalm);
      showImpacts(moment, isCalm);
      showBolts(moment, magnet);
      for (const shower of [sparks, dust, splinters]) shower.advance(seconds);
    },

    dress(figure, position, { step, phase, pawns }) {
      if (yard.isOperator(position)) {
        crane.placeRider(figure.position, yard.offsetOf(position));
        return;
      }
      const crown = crowns.get(position) ?? new Vector3();
      crowns.set(position, figure.placeOf("crown", crown));
      crown.y += 0.42;
      const isUp = (pawns[position]?.y ?? 0) > 0.05;
      const load = yard.stateAt(step).loads[position] ?? [];
      if (phase !== "RANKING" && !isUp) stackUp(stock, figure, load, crown);
    },
  };
}

/** Higher and higher, on top of the head. */
function stackUp(
  stock: ScrapStock,
  { object }: Figure,
  load: readonly Piece[],
  { x, y, z }: Vector3,
): void {
  load.forEach(({ kind, id }, index) => {
    const joint = stock.take(kind);
    if (!joint) return;
    // With the head, if somebody leans.
    const lean = -object.rotation.z * index * stackDistance;
    joint.position.set(x + lean, y + index * stackDistance, z);
    joint.rotation.set(0, object.rotation.y + id, 0);
    joint.scale.setScalar(carriedSize);
  });
}

/** The ranking covers the left side, so the winner stands on the right. */
function findFinaleShot({ x, y, z }: Pawn): Shot {
  const middle = MathUtils.clamp(x, -4.6, 4.6) - 1.3;
  return {
    position: [middle, y * 0.8 + 3.4, z * 0.6 + 9.2],
    target: [middle, y * 0.8 + 1, z * 0.6],
  };
}

function burstOf(count: number, spread: number, rise: number) {
  return { count, spread, rise };
}

function spark(color: string) {
  return (piece: Thing) => {
    addPart(piece, createCone(0.07, 0.3, 4), flat(color));
  };
}

function puff(radius: number, color: string) {
  return (piece: Thing) => {
    addPart(piece, createBall(radius, 9, 7), cel(color));
  };
}

function plate(color: string) {
  return (piece: Thing) => {
    addPart(piece, createBlock(0.24, 0.05, 0.16), cel(color));
  };
}
