import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { containerColors } from "./market.ts";
import { addContainer, addNeon, type NeonTube } from "./props.ts";

/**
 * Something that moves for the atmosphere only. It stands right below the root
 * of the district, and without any motion it stays the way it was built.
 */
export interface Mover {
  readonly object: Object3D;
  /** Places what was baked from the object. The same time, the same place. */
  readonly move: (prop: Object3D, seconds: number) => void;
}

const fullTurn = Math.PI * 2;

/** Where something is in a loop of that many seconds, from 0 to 1 */
function shareOf(seconds: number, loop: number, delay = 0): number {
  return (((seconds / loop + delay) % 1) + 1) % 1;
}

/** Puffs that rise, grow and shrink again, one after the other. */
export function createSteam(
  district: Object3D,
  [x, y, z]: Position,
  size: number,
  height: number,
  color: string = palette.bone,
): Mover[] {
  const puffCount = 3;
  return Array.from({ length: puffCount }, (_, puff) => {
    const place = (prop: Object3D, share: number) => {
      const drift = Math.sin(share * 5 + puff * 2) * size * 0.5;
      prop.position.set(x + drift + share * size, y + share * height, z);
      prop.scale.setScalar(size * Math.sin(Math.PI * (0.12 + share * 0.88)));
    };
    const object = addThing(district);
    for (const [across, up, radius] of [
      [0, 0, 0.5],
      [0.42, 0.12, 0.36],
      [-0.38, -0.06, 0.32],
    ] as const) {
      const ball = createBall(radius, 12, 8);
      addPart(object, ball, cel(color), [across, up, 0]).castShadow = false;
    }
    const delay = (puff + 0.4) / puffCount;
    place(object, delay);
    return {
      object,
      move: (prop, seconds) => place(prop, shareOf(seconds, 5.5, delay)),
    };
  });
}

/** The container that hangs from the gantry crane. */
export function createSwingingContainer(district: Object3D): Mover {
  const load = addGroup(district, [22.4, 5.8, -5.4]);
  const ink = cel(palette.ink);
  for (const side of [-0.8, 0.8]) {
    const top = new Vector3(side * 0.4, 0, 0);
    addRod(load, top, new Vector3(side, -0.9, 0), 0.03, ink);
  }
  addContainer(load, [0, -2.4, 0], 3, containerColors.purple);
  return {
    object: load,
    move(prop, seconds) {
      prop.rotation.set(
        0.035 * Math.sin(seconds * 0.9),
        0.09 * Math.sin(seconds * 0.31),
        0.07 * Math.sin(seconds * 1.15),
      );
    },
  };
}

/** Tubes with a loose contact: most of the time they shine. */
export function createFlickeringNeon(
  district: Object3D,
  tubes: readonly NeonTube[],
  position: Position,
  scale: number,
  delay: number,
): Mover {
  const neon = addGroup(district, position);
  neon.scale.setScalar(scale);
  addNeon(neon, tubes, [0, 0, 0], {
    radius: 0.042,
    segments: 60,
    sides: 6,
    tension: 0.15,
  });
  return {
    object: neon,
    move(prop, seconds) {
      const share = shareOf(seconds, 7, delay);
      prop.visible = share < 0.8 || Math.sin(share * 210) > 0.1;
    },
  };
}

/** Short stripes of light that slide to and fro on the water. */
export function createWaterLights(district: Object3D): Mover {
  const lights = addGroup(district);
  const random = createRandom(29);
  const colors = ["#3b7a94", palette.teal, palette.sunset, "#8fd0dc"];
  for (let stripe = 0; stripe < 70; stripe++) {
    const shape = createPanel(random.between(0.4, 1.7), 0.07);
    const [x, z] = [random.between(-34, 34), random.between(7.7, 12)];
    layDown(addDecal(lights, shape, flat(random.pick(colors)), [x, -0.925, z]));
  }
  return {
    object: lights,
    move(prop, seconds) {
      prop.position.x = 0.45 * Math.sin(seconds * 0.55);
      prop.position.z = 0.05 * Math.sin(seconds * 1.3);
    },
  };
}

/** Gulls that circle above the harbor. */
export function createGulls(district: Object3D): Mover {
  const center = { x: 8, y: 8.6, z: -8 };
  const flock = addGroup(district, [center.x + 7, center.y, center.z]);
  const wing: FlatPoint[] = [
    [0, -0.1],
    [0.3, 0.2],
    [0.8, 0.12],
    [0.34, 0.02],
    [0, -0.3],
    [-0.34, 0.02],
    [-0.8, 0.12],
    [-0.3, 0.2],
  ];
  for (const [x, y, z, size] of [
    [0, 0, 0, 1],
    [-1.7, 0.5, -0.6, 0.75],
    [1.5, -0.4, 0.5, 0.85],
    [2.9, 0.4, -0.3, 0.7],
  ] as const) {
    const gull = addDecal(flock, createCutout(wing), flat(palette.bone), [
      x,
      y,
      z,
    ]);
    gull.scale.setScalar(size);
  }
  return {
    object: flock,
    move(prop, seconds) {
      const angle = seconds * 0.16;
      prop.position.set(
        center.x + 7 * Math.cos(angle) * 1.6,
        center.y + 0.5 * Math.sin(seconds * 0.7),
        center.z + 1.5 * Math.sin(angle),
      );
      // From this far away, that is all one sees of their wings.
      prop.scale.y = 1 + 0.35 * Math.sin(seconds * 5);
    },
  };
}

/** The wheel of the wind pump looks like a sunflower. */
export function createSunflowerWheel(
  district: Object3D,
  position: Position,
): Mover {
  const wheel = addThing(district, position);
  const petal: FlatPoint[] = [
    [-0.1, 0.38],
    [-0.21, 0.8],
    [0, 1.16],
    [0.21, 0.8],
    [0.1, 0.38],
  ];
  for (let blade = 0; blade < 14; blade++) {
    const paint = cel(blade % 2 ? palette.acid : palette.fire);
    const part = addPart(wheel, createCutout(petal), paint, [
      0,
      0,
      blade % 2 ? 0.06 : 0,
    ]);
    part.rotation.z = (blade / 14) * fullTurn;
  }
  const middle = createCylinder(0.48, 0.48, 0.2, 24);
  const seeds = addPart(wheel, middle, cel("#5a3216"), [0, 0, 0.1]);
  seeds.rotation.x = Math.PI / 2;
  // Without a mark on it, nobody would see it turn.
  for (let seed = 0; seed < 9; seed++) {
    const angle = seed * 2.4;
    const reach = 0.1 + seed * 0.034;
    const dot = createDisc(0.05, 8);
    addDecal(wheel, dot, flat(palette.plank), [
      Math.cos(angle) * reach,
      Math.sin(angle) * reach,
      0.21,
    ]);
  }
  return {
    object: wheel,
    move: (prop, seconds) => {
      prop.rotation.z = -seconds * 0.5;
    },
  };
}

function buildRat(parent: Object3D, position: Position): Object3D {
  const rat = addThing(parent, position);
  const fur = cel("#6d6470");
  const body = addPart(rat, createBall(0.17, 12, 8), fur, [0, 0.13, 0]);
  body.scale.set(1.55, 0.85, 0.85);
  addPart(rat, createCone(0.1, 0.26, 10), fur, [0.32, 0.14, 0]).rotation.z =
    -Math.PI / 2;
  for (const side of [-1, 1]) {
    addPart(rat, createBall(0.06, 8, 6), cel("#d99a9a"), [
      0.2,
      0.26,
      side * 0.08,
    ]);
  }
  const tail = cel("#c98a8a");
  const [start, end] = [new Vector3(-0.22, 0.1, 0), new Vector3(-0.72, 0.2, 0)];
  addRod(rat, start, end, [0.035, 0.012], tail);
  return rat;
}

/** Now and then, a rat runs along the edge of the canal. */
export function createRunningRat(district: Object3D): Mover {
  const [left, right] = [-22.6, -1.4];
  const place = { y: 0.1, z: 7.12 };
  const rat = buildRat(district, [left + 8, place.y, place.z]);
  return {
    object: rat,
    move(prop, seconds) {
      const share = shareOf(seconds, 26, 0.12);
      // There, a break, and back again
      const isBack = share > 0.5;
      const run = Math.min(1, (share % 0.5) / 0.3);
      const way = isBack ? 1 - run : run;
      const isRunning = run < 1;
      prop.position.set(
        left + (right - left) * way,
        place.y + (isRunning ? 0.05 * Math.abs(Math.sin(seconds * 17)) : 0),
        place.z,
      );
      prop.rotation.y = isBack ? Math.PI : 0;
    },
  };
}

/** A cat that sleeps on the roof of the truck lets its tail hang down. */
export function createCatTail(district: Object3D, position: Position): Mover {
  const tail = addThing(district, position);
  const fur = cel("#2a2430");
  const [top, middle, end] = [
    new Vector3(),
    new Vector3(0.05, -0.34, 0.05),
    new Vector3(-0.08, -0.62, 0.05),
  ];
  addRod(tail, top, middle, 0.05, fur);
  addRod(tail, middle, end, [0.05, 0.035], fur);
  return {
    object: tail,
    move(prop, seconds) {
      prop.rotation.z = 0.4 * Math.sin(seconds * 1.4);
    },
  };
}

/** Somebody lost it, and it has been swimming here ever since. */
export function createDuck(district: Object3D, [x, y, z]: Position): Mover {
  const duck = addThing(district, [x, y, z], -0.5);
  const yellow = cel(palette.acid);
  addPart(duck, createBall(0.32, 16, 10), yellow, [0, 0.12, 0]).scale.set(
    1.25,
    0.75,
    0.95,
  );
  addPart(duck, createBall(0.2, 14, 10), yellow, [0.24, 0.46, 0]);
  const beak = createCone(0.08, 0.2, 8);
  addPart(duck, beak, cel(palette.orange), [0.47, 0.44, 0]).rotation.z =
    -Math.PI / 2;
  addDecal(
    duck,
    createBall(0.035, 8, 6),
    flat(palette.ink),
    [0.33, 0.54, 0.15],
  );
  const ripple = addPart(
    duck,
    createRing(0.5, 0.02, 4, 20),
    cel("#8fd0dc"),
    [0, 0.01, 0],
  );
  ripple.rotation.x = Math.PI / 2;
  ripple.castShadow = false;
  return {
    object: duck,
    move(prop, seconds) {
      prop.position.x = x + 0.7 * Math.sin(seconds * 0.23);
      prop.position.y = y + 0.05 * Math.sin(seconds * 1.7);
      prop.rotation.set(
        0.1 * Math.sin(seconds * 1.3),
        -0.5 + 0.5 * Math.sin(seconds * 0.4),
        0.1 * Math.sin(seconds * 1.7),
      );
    },
  };
}

/** Lamps that go out for a moment, like eyes that blink. */
export function createBlinkingLights(
  district: Object3D,
  places: readonly Position[],
  radius: number,
  color: string,
  loop: number,
): Mover {
  const lights = addGroup(district);
  for (const place of places) {
    const lamp = createCylinder(radius, radius, 0.05, 18);
    addDecal(lights, lamp, flat(color), place).rotation.x = Math.PI / 2;
  }
  return {
    object: lights,
    move(prop, seconds) {
      const share = shareOf(seconds, loop);
      prop.visible = share < 0.93 && (share < 0.8 || share > 0.84);
    },
  };
}

/** The blades of the fans on top of the cold store. */
export function createFanBlades(
  district: Object3D,
  position: Position,
  pace: number,
): Mover {
  const blades = addGroup(district, position);
  for (let blade = 0; blade < 4; blade++) {
    const angle = blade * 1.571;
    const shape = createBlock(0.62, 0.04, 0.2);
    const part = addPart(blades, shape, cel(palette.bone), [
      Math.cos(angle) * 0.32,
      0,
      Math.sin(angle) * 0.32,
    ]);
    part.rotation.y = -angle;
    part.castShadow = false;
  }
  return {
    object: blades,
    move: (prop, seconds) => {
      prop.rotation.y = seconds * pace;
    },
  };
}
