import { type Bone, type Object3D } from "three";
import {
  backZ,
  loadingRamp,
  type Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import { containerColors } from "../district/market.ts";
import { addContainer, addCrate, addWheel } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import { type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { roadY } from "./measures.ts";

const wallZ = backZ - 0.32;
const wallTop = 5.4;
const gateHeight = 2.75;
const gateWidth = 1.66;

/** The hall and everything beside the ramp, also the doors behind it */
const hallTone = createTone("surroundings", "#35505c");

const colors = {
  wall: "#2f5d68",
  darkWall: "#27505a",
  sill: "#a9b7b0",
  gate: "#d9772a",
  darkGate: "#b85e1c",
  road: "#3b3947",
  darkRoad: "#312f3c",
  hole: "#171220",
} as const;

/** The back of the market hall, where everything arrives and leaves. */
export function buildYard(plan: Object3D, ramp: Ramp): void {
  giveTone(plan, hallTone);
  const road = createPanel(60, 40);
  layDown(
    addPart(plan, road, cel("#ffffff", { drawing: asphalt }), [0, roadY, 14]),
  );
  buildWall(plan, ramp);
  buildLanes(plan, ramp);
  const beyond = ramp.halfWidth;
  for (const x of [-beyond + 1.2, 0, beyond - 1.2]) {
    addHangingLamp(plan, [x, 4.35, backZ + 0.12], 0).castShadow = false;
  }
  const left = addGroup(plan, [-beyond - 3.4, roadY, 0]);
  addContainer(left, [-0.2, 0, -1.6], 4.4, containerColors.purple);
  addContainer(left, [-0.7, 1.5, -1.7], 4.4, containerColors.teal);
  addCrate(left, [0.6, 0, 1], 1.05, 0.25);
  addCrate(left, [-0.7, 0, 1.4], 0.9, -0.3, palette.palePlank);
  addCrate(left, [0.4, 1.05, 1], 0.75, 0.6);
  const right = addGroup(plan, [beyond + 3.2, roadY, 0]);
  addContainer(right, [0.6, 0, -1.6], 4.4, containerColors.red);
  for (const [x, z] of [
    [-1.2, 0.6],
    [-0.2, 1],
    [-0.9, 1.7],
  ] as const) {
    addStandingBarrel(right, [x, 0, z]);
  }
  // Somebody changed a wheel here once, and will come back for it.
  const tires = addThing(right, [1.1, 0, 1.4]);
  for (let tire = 0; tire < 3; tire++) {
    const wheel = addGroup(tires, [tire * 0.04, 0.17 + tire * 0.33, 0]);
    wheel.rotation.x = Math.PI / 2;
    const shape = { radius: 0.56, width: 0.32, sides: 22 };
    addWheel(wheel, [0, 0, 0], shape, { radius: 0.24, width: 0.34 });
  }
}

/** Asphalt that has seen too many trucks. */
const asphalt: Drawing = {
  width: 1200,
  height: 800,
  draw(context) {
    const { between } = createRandom(44);
    context.fillStyle = colors.road;
    context.fillRect(0, 0, this.width, this.height);
    context.strokeStyle = colors.darkRoad;
    context.lineCap = "round";
    for (let track = 0; track < 26; track++) {
      const x = between(150, 1050);
      context.lineWidth = between(3, 7);
      context.beginPath();
      context.moveTo(x, between(0, 200));
      context.bezierCurveTo(
        x + between(-20, 20),
        300,
        x + between(-40, 40),
        500,
        x + between(-120, 120),
        800,
      );
      context.stroke();
    }
    for (let patch = 0; patch < 16; patch++) {
      context.fillStyle = patch % 2 ? "#45424f" : colors.darkRoad;
      const [x, y] = [between(0, 1150), between(0, 760)];
      context.fillRect(x, y, between(30, 90), between(12, 40));
    }
  },
};

function buildWall(plan: Object3D, ramp: Ramp): void {
  const wall = addThing(plan);
  const height = wallTop - roadY;
  const slab = createBlock(46, height, 0.4);
  addPart(wall, slab, cel(colors.wall), [0, roadY + height / 2, wallZ - 0.32]);
  // Corrugated, like every hall that had to be cheap.
  for (let rib = -57; rib <= 57; rib++) {
    const strip = createBlock(0.12, wallTop - 0.2, 0.06);
    addPart(wall, strip, cel(colors.darkWall), [
      rib * 0.4,
      wallTop / 2,
      wallZ - 0.1,
    ]).castShadow = false;
  }
  const base = createBlock(46, -roadY, 0.7);
  addPart(plan, base, cel("#7d8a8c"), [0, roadY / 2 - 0.02, wallZ - 0.02]);
  for (let bay = 0; bay < ramp.bayCount; bay++) {
    buildGateFrame(plan, ramp.findBayX(bay));
  }
  // Behind the windows, somebody pretends to work.
  const ribbon = addThing(plan, [0, 4.2, wallZ - 0.08]);
  for (let window = -9; window <= 9; window++) {
    const isLit = (window * 7 + 70) % 5 < 2;
    const frame = createBox(1.9, 0.95, 0.12, 0.02);
    addPart(ribbon, frame, cel("#1d2f38"), [window * 2.2, 0, 0]);
    const pane = createPanel(1.66, 0.72);
    const paint = flat(isLit ? palette.windowLight : "#e07a22");
    addDecal(ribbon, pane, paint, [window * 2.2, 0, 0.08]);
    const bar = createPanel(0.07, 0.72);
    addDecal(ribbon, bar, flat("#1d2f38"), [window * 2.2, 0, 0.09]);
  }
}

function buildGateFrame(plan: Object3D, x: number): void {
  const frame = addThing(plan, [x, 0, wallZ]);
  const inside = createPanel(gateWidth, gateHeight);
  addPart(frame, inside, flat(colors.hole), [0, gateHeight / 2, -0.06]);
  for (const side of [-1, 1]) {
    const post = createBox(0.2, gateHeight + 0.2, 0.42, 0.03);
    const place = [side * (gateWidth / 2 + 0.1), gateHeight / 2, 0.06] as const;
    addPart(frame, post, cel(palette.acid), place);
    for (let stripe = 0; stripe < 4; stripe++) {
      const mark = createBlock(0.21, 0.24, 0.43);
      addPart(frame, mark, cel(palette.ink), [
        place[0],
        0.35 + stripe * 0.68,
        place[2],
      ]);
    }
  }
  const beam = createBox(gateWidth + 0.5, 0.34, 0.5, 0.03);
  addPart(frame, beam, cel(colors.sill), [0, gateHeight + 0.22, 0.08]);
}

/** Where the trucks have to go. Hardly anybody hits it. */
function buildLanes(plan: Object3D, ramp: Ramp): void {
  const white = flat(palette.bone, { isPulledForward: true });
  const length = 9;
  for (let line = 0; line <= ramp.bayCount; line++) {
    const x = line * loadingRamp.bayWidth - ramp.halfWidth;
    for (let dash = 0; dash < 4; dash++) {
      const stroke = createPanel(0.12, 1.5);
      const z = -backZ + 1.2 + dash * (length / 4);
      layDown(addDecal(plan, stroke, white, [x, roadY + 0.02, z]));
    }
  }
}

/** The doors behind the platforms. One opens for whoever comes back. */
export class Gates {
  readonly #doors: readonly { joint: Bone; x: number; openness: number }[];

  constructor(pieces: Pieces, ramp: Ramp) {
    this.#doors = Array.from({ length: ramp.bayCount }, (_, bay) => ({
      joint: pieces.add((door) => buildDoor(giveTone(door, hallTone))),
      x: ramp.findBayX(bay),
      openness: 0,
    }));
  }

  show(pawns: readonly Pawn[], seconds: number): void {
    for (const door of this.#doors) {
      const isUsed = pawns.some(
        (pawn) =>
          !hasFallen(pawn) &&
          Math.abs(pawn.x - door.x) < 0.7 &&
          pawn.z < backZ + 1.1 &&
          pawn.velocityZ > 0.6,
      );
      // Up at once, and down with a bit of thought.
      const pace = isUsed ? 30 : 4;
      const share = 1 - Math.exp(-pace * seconds);
      door.openness += ((isUsed ? 1 : 0) - door.openness) * share;
      const { joint, x, openness } = door;
      joint.position.set(x, gateHeight * openness * 0.86, wallZ + 0.02);
      joint.scale.set(1, 1 - 0.86 * openness, 1);
    }
  }
}

function buildDoor(door: Thing): void {
  const slats = 9;
  const height = gateHeight / slats;
  for (let slat = 0; slat < slats; slat++) {
    const board = createBlock(gateWidth, height * 0.96, 0.08);
    const paint = cel(slat % 2 ? colors.gate : colors.darkGate);
    addPart(door, board, paint, [0, (slat + 0.5) * height, 0]);
  }
  const handle = createBlock(0.5, 0.09, 0.12);
  addPart(door, handle, cel(palette.iron), [0, 0.42, 0.05]);
}

/** From the front, they are far away. */
const signalSize = 1.4;

/** Above every gate: green as long as nobody wants the platform. */
export class Signals {
  readonly #lights: readonly { green: Bone; red: Bone; glow: Bone }[];

  constructor(pieces: Pieces, ramp: Ramp) {
    this.#lights = Array.from({ length: ramp.bayCount }, (_, bay) => {
      const x = ramp.findBayX(bay);
      const [green, red, glow] = [
        pieces.add((piece) => buildSignal(piece, "#6fbf3a", 1)),
        pieces.add((piece) => buildSignal(piece, palette.red, -1)),
        pieces.add((piece) => {
          const burst = createCutout(createBurst(0.62));
          addDecal(piece, burst, flat(palette.red));
          const core = createCutout(createBurst(0.4));
          addDecal(piece, core, flat("#ffb14a"), [0, 0, 0.01]);
        }),
      ];
      for (const joint of [green, red]) {
        joint.position.set(x, gateHeight + 0.62, wallZ + 0.16);
      }
      glow.position.set(x - 0.22 * signalSize, gateHeight + 0.62, wallZ + 0.4);
      return { green, red, glow };
    });
  }

  show(ramp: Ramp, step: number): void {
    this.#lights.forEach(({ green, red, glow }, bay) => {
      const urgency = ramp.findUrgency(bay, step);
      const isSafe = urgency === 0 && ramp.offsetAt(bay, step) === 0;
      green.scale.setScalar(isSafe ? signalSize : 0);
      red.scale.setScalar(isSafe ? 0 : signalSize);
      const isLit = urgency > 0 && Math.floor(step / 4) % 2 === 0;
      glow.scale.setScalar(isLit ? 1 : 0);
    });
  }
}

/** @param side Which of the two lamps is on. */
function buildSignal(piece: Thing, color: string, side: number): void {
  const box = createBox(0.92, 0.42, 0.24, 0.05);
  addPart(piece, box, cel(palette.rubber));
  for (const lamp of [-1, 1]) {
    const isOn = lamp === side;
    const glass = createCylinder(0.15, 0.15, 0.08, 16);
    const paint = isOn ? flat(color) : cel("#3a3340");
    const part = addPart(piece, glass, paint, [lamp * 0.22, 0, 0.13]);
    part.rotation.x = Math.PI / 2;
  }
}

function createBurst(size: number) {
  return Array.from({ length: 20 }, (_, corner) => {
    const angle = (corner / 20) * 2 * Math.PI;
    const reach = corner % 2 ? size * 0.6 : size;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}

/** What a lamp looks like that follows the best one. */
export function buildBeam(beam: Object3D): void {
  const light = flat(palette.lampLight, { opacity: 0.17 });
  const height = 8;
  const cone = createCutout([
    [-0.3, height],
    [0.3, height],
    [1.12, 0],
    [-1.12, 0],
  ]);
  // Behind whoever stands in it, so that they keep their colors.
  addDecal(beam, cone, light, [0, 0, -0.7]);
  const pool = flat(palette.lampCore, { opacity: 0.5 });
  layDown(addDecal(beam, createDisc(1.12, 40), pool, [0, 0.03, 0]));
  const edge = flat(palette.acid, { isPulledForward: true });
  layDown(addDecal(beam, createRing(1.12, 0.06, 4, 40), edge)).scale.z = 0.1;
}
