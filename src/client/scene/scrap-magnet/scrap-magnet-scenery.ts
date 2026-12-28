import { Group, MathUtils, Vector3 } from "three";
import {
  scrapMagnet as rules,
  type ScrapKind,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import {
  arrivalSteps,
  findShownStep,
  listLoot,
  listScrap,
  looseSteps,
  showMagnet,
  type ShownMagnet,
} from "../../minigames/scrap-magnet/shown-magnet.ts";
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
import { Pieces } from "../minigame/pieces.ts";
import { Shower } from "../minigame/shower.ts";
import { createBall, createBlock, createCone } from "../shapes/geometries.ts";
import { Crane } from "./crane.ts";
import { findPressMouth, Press, pressSides, throwSteps } from "./press.ts";
import { ScrapStock } from "./scrap.ts";
import { buildWreckYard, heap } from "./wreck-yard.ts";

export const fieldOfView = 32;

/** From one press to the other one. */
export const gameShot: Shot = {
  position: [0, 10.3, 16.2],
  target: [0, 1.15, 0],
};
/** The explanation covers the left side, so everything is a bit to the right. */
const introShot: Shot = {
  position: [-7.6, 7.2, 19.4],
  target: [-4, 1.3, 0],
};

/** From one piece in somebody's arms to the next one on top of it. */
const stackDistance = 0.25;
/** Somebody has thrown something into the press, and where it came from. */
interface Delivery {
  readonly step: number;
  readonly side: number;
  readonly load: readonly ScrapKind[];
  readonly from: Vector3;
}

/** Schrottmagnet: a yard full of scrap with a crane above it. */
export function buildScrapMagnetScenery(
  yard: Scrapyard,
  readOwn: () => number,
): BuildScenery {
  return (workshop) => createScenery(workshop, yard, readOwn);
}

function createScenery(
  { baker, materials, camera }: Workshop,
  yard: Scrapyard,
  readOwn: () => number,
): Scenery {
  const ground = new Group();
  buildWreckYard(ground);
  const pieces = new Pieces();
  const flying = new Pieces();
  const stock = new ScrapStock(pieces);
  const crane = new Crane(pieces, yard);
  const presses = pressSides.map(
    (side) => [side, new Press(pieces, side)] as const,
  );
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
  pieces.bake(baker, materials);
  flying.bake(baker, materials);

  let magnet: ShownMagnet | undefined;
  /** What somebody carries, as they are shown. */
  const loads: (readonly ScrapKind[])[] = [];
  const deliveries = new Map<number, Delivery>();
  const places = new Map<number, Vector3>();
  /** By side, in which step somebody has thrown something in. */
  const latestSlams = new Map<number, number>();
  let latestImpact = -1;
  const place = new Vector3();

  function showScrap(moment: Moment): void {
    for (const { kind, x, z, age, id } of listScrap(yard, moment)) {
      const joint = stock.take(kind);
      const missing = Math.max(0, -age) / arrivalSteps;
      joint?.position.set(x, 0.13 + 5 * missing, z);
      joint?.rotation.set(missing * 5, id * 1.3, missing * 3);
      if (kind === "CAN" && joint) joint.position.y += 0.08;
    }
  }

  /** What hangs below the magnet, and later flies onto the heap. */
  function showLoot(shown: ShownMagnet): void {
    const isFree = shown.age - rules.fall - rules.hold - rules.lift;
    const share = MathUtils.clamp(isFree / looseSteps, 0, 1);
    listLoot(yard, shown).forEach(({ kind, x, z }, index) => {
      const joint = stock.take(kind);
      if (!joint) return;
      const rise = Math.min(1, (shown.age - rules.fall) / 2);
      const top = shown.y - 0.1 - (index % 2) * 0.09;
      place.set(shown.x + x, MathUtils.lerp(0.15, top, rise), shown.z + z);
      joint.position.set(
        MathUtils.lerp(place.x, heap[0], share),
        MathUtils.lerp(place.y, heap[1], share) + 7 * share * (1 - share),
        MathUtils.lerp(place.z, heap[2], share),
      );
      joint.rotation.set(index + share * 7, index * 2, index * 0.7 + share * 5);
    });
  }

  function showLoads(moment: Moment): void {
    const own = readOwn();
    moment.pawns.forEach((_, position) => {
      const step = findShownStep(position, own, moment);
      loads[position] = yard.stateAt(step).loads[position] ?? [];
      const latest = yard.findLatestDeliveryOf(position, step);
      if (!latest || deliveries.get(position)?.step === latest.step) return;
      deliveries.set(position, {
        step: latest.step,
        side: latest.side,
        load: yard.stateAt(latest.step - 1).loads[position] ?? [],
        from:
          places.get(position)?.clone() ??
          new Vector3(...findPressMouth(latest.side)),
      });
    });
  }

  /** From somebody's arms into the press. */
  function showDeliveries(moment: Moment): void {
    for (const [position, { step, side, load, from }] of deliveries) {
      const age = findShownStep(position, readOwn(), moment) - step;
      // Whoever goes back in time has not thrown anything yet.
      if (age < 0) deliveries.delete(position);
      if (age < 0 || age >= throwSteps) continue;
      const share = age / throwSteps;
      load.forEach((kind, index) => {
        const joint = stock.take(kind);
        if (!joint) return;
        const [x, y, z] = findPressMouth(side);
        joint.position.set(
          MathUtils.lerp(from.x, x, share),
          MathUtils.lerp(from.y + index * stackDistance, y, share) +
            2.6 * share * (1 - share),
          MathUtils.lerp(from.z, z + (index - 1) * 0.3, share),
        );
        joint.rotation.set(share * 4, index, share * 6);
      });
    }
  }

  function showPress(
    side: (typeof pressSides)[number],
    press: Press,
    moment: Moment,
    isCalm: boolean,
  ): void {
    const step = yard.findLatestDeliveryTo(side, moment.seenStep)?.step;
    const age = step === undefined ? Infinity : moment.seenStep - step;
    const pressed = Math.min(
      rules.target,
      yard.stateAt(moment.seenStep).pressed,
    );
    const isDown = press.show(pressed, age);
    if (!isDown || step === undefined || latestSlams.get(side) === step) return;
    latestSlams.set(side, step);
    const [x, y, z] = findPressMouth(side);
    const front = x - side * 0.6;
    splinters.burst({ x: front, y: y + 0.4, z }, burstOf(8, 2.6, 4));
    dust.burst({ x: front, y, z }, burstOf(8, 1.6, 0.8));
    if (!isCalm) camera.shake(0.045);
  }

  function hitGround({ age, drop, x, z }: ShownMagnet, isCalm: boolean): void {
    if (!drop || latestImpact === drop.step || age < rules.fall) return;
    latestImpact = drop.step;
    if (age > rules.fall + 6) return;
    const y = rules.lowestHeight - 0.1;
    sparks.burst({ x, y, z }, burstOf(16, 3.4, 1.8));
    dust.burst({ x, y: 0.1, z }, burstOf(12, 2.4, 0.5));
    if (!isCalm) camera.shake(0.05);
  }

  return {
    objects: [
      materials.createGroup(baker.bake(ground)),
      pieces.object,
      flying.object,
    ],
    framing: { center: new Vector3(0, 0.5, 0), extent: 12, lineScale: 1.05 },
    turnToCamera: 0.6,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...gameShot, pace: 2.6 };
      return { ...findFinaleShot(pawn), pace: 2.4 };
    },

    performFor(position, moment): Performance | undefined {
      const { phase, pawns, winners } = moment;
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (yard.isOperator(position)) {
        if (phase === "RANKING") {
          return { action: winners.includes(position) ? "CHEER" : "SULK" };
        }
        // It goes down faster than anybody likes.
        const isFalling = pawn.shoveCoolDownSteps > yard.reload - rules.fall;
        return { action: isFalling ? "DUCK" : "SURF" };
      }
      if (pawn.staggerSteps > 0) {
        return { action: pawn.y > 0.05 ? "FALL" : "SULK" };
      }
      if (phase !== "PLAYING") return undefined;
      const step = findShownStep(position, readOwn(), moment);
      const load = yard.stateAt(step).loads[position] ?? [];
      return load.length > 0 ? { action: "CARRY" } : undefined;
    },

    /** The ring of an operator is up there with them. */
    groundBelow(pawn) {
      const isRiding = pawn.staggerSteps === 0 && pawn.y > rules.plateHeight;
      return isRiding ? pawn.y : 0;
    },

    advance(moment, seconds, isCalm) {
      const own = readOwn();
      stock.putAllBack();
      magnet = showMagnet(yard, moment, own);
      const speed = {
        x: moment.pawns[0]?.velocityX ?? 0,
        z: moment.pawns[yard.operatorCount - 1]?.velocityZ ?? 0,
      };
      crane.show(magnet, speed, isCalm ? 0 : seconds);
      showScrap(moment);
      // Once it is over, nothing hangs in the air anymore.
      if (moment.phase !== "RANKING") showLoot(magnet);
      showLoads(moment);
      showDeliveries(moment);
      for (const [side, press] of presses) {
        showPress(side, press, moment, isCalm);
      }
      hitGround(magnet, isCalm);
      for (const shower of [sparks, dust, splinters]) shower.advance(seconds);
    },

    dress(figure, position) {
      if (yard.isOperator(position)) {
        crane.placeRider(figure.position, yard.offsetOf(position));
        return;
      }
      const held = places.get(position) ?? new Vector3();
      places.set(position, findHeldPlace(figure, held));
      stackUp(stock, figure, loads[position] ?? [], held);
    },
  };
}

/** Higher and higher, until nobody can see where they are going. */
function stackUp(
  stock: ScrapStock,
  { heading }: Figure,
  load: readonly ScrapKind[],
  { x, y, z }: Vector3,
): void {
  load.forEach((kind, index) => {
    const joint = stock.take(kind);
    const lean = (index % 2 ? -1 : 1) * 0.05 * index;
    joint?.position.set(x + lean, y + index * stackDistance, z);
    joint?.rotation.set(0, heading + index * 0.5, lean * 2);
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
