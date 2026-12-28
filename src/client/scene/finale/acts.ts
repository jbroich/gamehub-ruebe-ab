import { Matrix4, Quaternion, Vector3 } from "three";
import { beats } from "../../minigames/finale/plan.ts";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { placeOn } from "../figures/wear.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import { buildCrate } from "../minigame/goods.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCylinder,
} from "../shapes/geometries.ts";
import { Bursts } from "./particles.ts";

/** What belongs to the entrance of a winner, besides the winner. */
export interface Act {
  /**
   * Is called for every frame, once the figure is where it belongs.
   * @param seconds Since the winner appeared.
   * @param before The same for the last frame.
   */
  show(figure: Figure, seconds: number, before: number): void;
  hide(): void;
}

type CreateAct = (pieces: Pieces, shake: (strength: number) => void) => Act;

const left = new Vector3();
const right = new Vector3();
const ahead = new Vector3();
const across = new Vector3();
const along = new Vector3();
const matrix = new Matrix4();
const basis = new Matrix4();
const turn = new Quaternion();

/** Whether a moment lies between the last frame and this one. */
function isDue(at: number, before: number, now: number): boolean {
  return before < at && at <= now;
}

/** A place in the coordinates of the design, on something that moves. */
function findPlace(
  figure: Figure,
  [x, y, z]: readonly [number, number, number],
  target: Vector3,
): Vector3 {
  return target.set(x, y, z).applyMatrix4(placeOn(figure, "chest", matrix));
}

/** Where the figure looks, on the ground. */
function findFront({ object }: Figure, target: Vector3): Vector3 {
  const { y } = object.rotation;
  return target.set(Math.sin(y), 0, Math.cos(y));
}

const createKnarzAct: CreateAct = (pieces, shake) => {
  const size = { halfWidth: 0.3, halfDepth: 0.24, height: 0.42 };
  const crate = pieces.add((thing) => buildCrate(thing, size));
  const splinters = new Bursts(pieces, {
    count: 34,
    shapes: [
      [0.42, 0.07, 0.03],
      [0.24, 0.09, 0.03],
      [0.32, 0.05, 0.04],
    ].map(([width = 0, height = 0, depth = 0], index) => (part) => {
      const color = index % 2 ? palette.palePlank : palette.plank;
      addPart(part, createBlock(width, height, depth), cel(color));
    }),
    gravity: 11,
    seconds: 1.5,
    seed: 5,
  });
  const { crushes } = beats.KNARZ;
  return {
    show(figure, seconds, before) {
      figure.placeOf("leftHand", left);
      figure.placeOf("rightHand", right);
      crate.position.addVectors(left, right).multiplyScalar(0.5);
      crate.position.y += 0.04;
      if (isDue(crushes, before, seconds)) {
        splinters.burst(crate.position, { count: 34, spread: 3, rise: 4.2 });
        shake(0.07);
      }
      if (seconds >= crushes) hidePiece(crate);
      else {
        crate.rotation.y = figure.object.rotation.y;
        // It gives way, but not for long.
        const width = left.distanceTo(right) - 0.16;
        const share = Math.min(1, width / (2 * size.halfWidth));
        const trembling = 0.015 * Math.sin(seconds * 70);
        crate.rotation.z = trembling * (seconds > 0.3 ? 2 : 0);
        crate.scale.set(share, 2 - share, 1);
      }
      splinters.advance(seconds - before);
    },
    hide() {
      hidePiece(crate);
      splinters.hide();
    },
  };
};

const flameColors = [palette.neonOrange, palette.fire, palette.neonYellow];

const createZunderAct: CreateAct = (pieces, shake) => {
  const flames = pieces.addLinked(
    Array.from({ length: 18 }, (_, index) => (flame) => {
      const color = flameColors[index % 3] ?? palette.fire;
      const ball = createBall(0.16, 9, 6);
      const body = addPart(flame, ball, flat(color));
      body.scale.set(1, 1.35, 1);
      body.castShadow = false;
    }),
  );
  const smoke = new Bursts(pieces, {
    count: 8,
    shapes: [0.11, 0.08, 0.14].map((radius) => (puff) => {
      addPart(puff, createBall(radius, 10, 7), cel("#6a6470"));
    }),
    gravity: -1.6,
    seconds: 1.3,
    seed: 9,
  });
  const { spitsFrom, spitsUntil } = beats.ZUNDER;
  const jetSeconds = 0.42;
  return {
    show(figure, seconds, before) {
      if (isDue(spitsFrom, before, seconds)) shake(0.05);
      const mouth = findPlace(figure, [0.02, 1.98, 0.5], left);
      const direction = findFront(figure, ahead).setY(0.95).normalize();
      flames.forEach((flame, index) => {
        const cycle = seconds / jetSeconds + index / flames.length;
        const share = cycle % 1;
        const leftMouthAt = seconds - share * jetSeconds;
        if (leftMouthAt < spitsFrom || leftMouthAt > spitsUntil) {
          hidePiece(flame);
          return;
        }
        const round = Math.floor(cycle) * 7 + index * 3;
        const reach = 0.12 + share * 2.3;
        flame.position.copy(mouth).addScaledVector(direction, reach);
        const wobble = share * 0.34;
        flame.position.x += wobble * Math.sin(round);
        flame.position.y += wobble * Math.cos(round * 1.7);
        flame.quaternion.setFromUnitVectors(across.set(0, 1, 0), direction);
        const size = (0.35 + 2.1 * share) * Math.min(1, (1 - share) * 3.4);
        flame.scale.setScalar(size);
      });
      for (const puff of [0.08, 0.3, 0.55]) {
        if (isDue(spitsUntil + puff, before, seconds)) {
          smoke.burst(mouth, { count: 2, spread: 0.25, rise: 0.5 });
        }
      }
      smoke.advance(seconds - before);
    },
    hide() {
      flames.forEach(hidePiece);
      smoke.hide();
    },
  };
};

function buildCoin(parent: Parameters<typeof addPart>[0], radius: number) {
  const gold = cel(palette.acid);
  const coin = addPart(parent, createCylinder(radius, radius, 0.03, 14), gold);
  coin.rotation.x = Math.PI / 2;
  const inner = createCylinder(radius * 0.62, radius * 0.62, 0.036, 10);
  addPart(parent, inner, cel("#d9a514")).rotation.x = Math.PI / 2;
}

const createBaronAct: CreateAct = (pieces) => {
  const coin = pieces.add((thing) => buildCoin(thing, 0.095));
  const { flicks, catches } = beats.BARON;
  const flightSeconds = catches - flicks;
  return {
    show(figure, seconds) {
      if (seconds < flicks - 0.15) return hidePiece(coin);
      figure.placeOf("leftHand", coin.position);
      coin.scale.setScalar(1);
      const share = (seconds - flicks) / flightSeconds;
      const isFlying = share > 0 && share < 1;
      coin.position.y += 0.1 + (isFlying ? 4.4 * share * (1 - share) : 0);
      coin.rotation.set(isFlying ? share * 34 : Math.PI / 2, 0, 0);
      if (share >= 1.05) hidePiece(coin);
    },
    hide: () => hidePiece(coin),
  };
};

const createSplitterAct: CreateAct = (pieces, shake) => {
  // The blade is where the strings would be.
  const shovel = pieces.add((thing) => {
    const [wood, steel] = [cel(palette.plank), cel(palette.steel)];
    addPart(thing, createCylinder(0.026, 0.03, 0.95, 10), wood, [0, 0.62, 0]);
    addPart(thing, createBlock(0.2, 0.05, 0.05), wood, [0, 1.1, 0]);
    addPart(thing, createBlock(0.36, 0.38, 0.035), steel, [0, 0, 0]);
    const tip = addPart(
      thing,
      createCylinder(0.18, 0.18, 0.035, 18),
      steel,
      [0, -0.18, 0],
    );
    tip.rotation.x = Math.PI / 2;
    addPart(thing, createCylinder(0.045, 0.06, 0.2, 10), steel, [0, 0.24, 0]);
  });
  const { strokes } = beats.SPLITTER;
  return {
    show(figure, seconds, before) {
      if (strokes.some((at) => isDue(at, before, seconds))) shake(0.025);
      const belly = findPlace(figure, [-0.22, 1.3, 0.42], left);
      figure.placeOf("rightHand", right);
      along.subVectors(right, belly).normalize();
      findFront(figure, ahead);
      ahead.addScaledVector(along, -ahead.dot(along)).normalize();
      across.crossVectors(along, ahead);
      basis.makeBasis(across, along, ahead);
      shovel.quaternion.copy(turn.setFromRotationMatrix(basis));
      shovel.position.copy(belly);
      shovel.scale.setScalar(1);
    },
    hide: () => hidePiece(shovel),
  };
};

const createLockeAct: CreateAct = (pieces, shake) => {
  // What she has saved up over the years.
  const savings = new Bursts(pieces, {
    count: 24,
    shapes: [(part) => buildCoin(part, 0.075)],
    gravity: 11,
    seconds: 1.6,
    seed: 3,
  });
  const { slams } = beats.LOCKE;
  return {
    show(figure, seconds, before) {
      if (isDue(slams, before, seconds)) {
        figure.placeOf("leftHand", left);
        left.y = figure.position.y + 0.25;
        savings.burst(left, { count: 24, spread: 1.9, rise: 5.2 });
        shake(0.08);
      }
      savings.advance(seconds - before);
    },
    hide: () => savings.hide(),
  };
};

const createKolbenAct: CreateAct = (pieces, shake) => {
  const popcorn = new Bursts(pieces, {
    count: 44,
    shapes: [0.05, 0.065, 0.045].map((radius) => (part) => {
      const paint = cel("#fff6dc");
      for (const [x, y, z] of [
        [0, 0, 0],
        [radius, radius * 0.5, 0],
        [-radius * 0.6, radius * 0.8, radius * 0.4],
        [0, radius * 0.3, -radius],
      ] as const) {
        addPart(part, createBall(radius, 7, 5), paint, [x, y, z]);
      }
    }),
    gravity: 8,
    seconds: 1.9,
    seed: 13,
  });
  const { pops } = beats.KOLBEN;
  return {
    show(figure, seconds, before) {
      for (const [index, at] of pops.entries()) {
        if (!isDue(at, before, seconds)) continue;
        findPlace(figure, [0.04, 2.85, 0.05], left);
        popcorn.burst(left, { count: 11, spread: 1.6, rise: 5 });
        if (index === 0) shake(0.05);
      }
      popcorn.advance(seconds - before);
    },
    hide: () => popcorn.hide(),
  };
};

const creators: Readonly<Record<FigureName, CreateAct>> = {
  KNARZ: createKnarzAct,
  ZUNDER: createZunderAct,
  BARON: createBaronAct,
  SPLITTER: createSplitterAct,
  LOCKE: createLockeAct,
  KOLBEN: createKolbenAct,
};

/** @param shake Lets the picture jump, for whatever is loud enough. */
export function createAct(
  name: FigureName,
  pieces: Pieces,
  shake: (strength: number) => void,
): Act {
  const act = creators[name](pieces, shake);
  act.hide();
  return act;
}
