import { type Bone, type Object3D, Vector3 } from "three";
import {
  bottleHunt,
  findLoad,
  type Machine as Place,
  type MachineState,
} from "../../../shared/minigames/bottle-hunt.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { Debris } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { buildBottle } from "./bottles.ts";

const height = 2.45;
const holeY = 1.42;
/** From the middle of a machine to the panel with the hole. */
const frontZ = 0.72;
/** How long a bottle flies from the top of the tower into the hole. */
const flightSteps = 8;
/** So long, a machine shows off with the last money it has paid. */
const partySteps = 1.6 * stepsPerSecond;
const digitCount = 2;

interface Machine {
  readonly place: Place;
  readonly heading: number;
  readonly body: Bone;
  readonly lamp: Bone;
  readonly flash: Bone;
  readonly coin: Bone;
  readonly bottles: readonly Bone[];
  readonly digits: readonly (readonly Bone[])[];
  shownPayment: number;
}

/** They take bottles, their time, and in the end they pay. */
export class Machines {
  readonly #machines: readonly Machine[];
  readonly #coins: Debris;
  readonly #spot = new Vector3();

  /** @param digits Kept apart, because each of them consists of many pieces. */
  constructor(pieces: Pieces, digits: Pieces, places: readonly Place[]) {
    this.#machines = places.map((place) => ({
      place,
      heading: Math.atan2(place.facingX, place.facingZ),
      body: pieces.add(buildBody),
      lamp: pieces.add(buildLamp),
      flash: pieces.add(buildFlash),
      coin: pieces.add((piece) => buildCoin(piece, 0.42)),
      bottles: [0, 1].map((kind) =>
        pieces.add((piece) => buildBottle(piece, kind)),
      ),
      digits: Array.from({ length: digitCount }, () =>
        segments.map((segment) =>
          digits.add((piece) => buildSegment(piece, segment)),
        ),
      ),
      shownPayment: -Infinity,
    }));
    this.#coins = new Debris(pieces, {
      shapes: [(piece) => buildCoin(piece, 0.15)],
      count: 26,
      life: 1.1,
      gravity: 12,
    });
  }

  /** @returns whether one of them has just paid somebody. */
  show(
    states: readonly MachineState[],
    { pawns, step }: { pawns: readonly Pawn[]; step: number },
    seconds: number,
    isCalm: boolean,
  ): boolean {
    let hasPaid = false;
    this.#machines.forEach((machine, index) => {
      const state = states[index];
      if (!state) return;
      const { place, heading, body, lamp, flash } = machine;
      const { customer, count, tookAt, paid } = state;
      const isServing = customer !== undefined;
      const sinceBottle = count > 0 ? step - tookAt : Infinity;
      const sincePaid = paid ? step - paid.step : Infinity;
      const isParty = sincePaid >= 0 && sincePaid < partySteps;
      // It swallows: down at once, and slowly up again.
      const gulp = Math.exp(-Math.max(0, sinceBottle) / 2.4);
      const joy = isParty ? 0.06 * Math.abs(Math.sin(sincePaid * 0.42)) : 0;
      const sway = isCalm ? 0 : gulp * 0.05 * Math.sin(step * 2.4);
      body.position.set(place.x, 0, place.z);
      body.rotation.set(0, heading, sway);
      body.scale.set(
        1 + 0.05 * gulp,
        isCalm ? 1 : 1 - 0.07 * gulp + joy,
        1 + 0.05 * gulp,
      );
      this.#put(lamp, machine, 1.12, signY - 0.1, signZ - 0.25);
      const isLit = isParty ? Math.floor(step / 4) % 2 === 0 : isServing;
      lamp.scale.setScalar(isLit ? 1.25 : 1);
      this.#put(flash, machine, 0, holeY, frontZ + 0.16);
      flash.scale.setScalar(sinceBottle < 5 && sinceBottle >= 0 ? 1 : 0);
      this.#throwBottles(machine, state, pawns, step);
      this.#pay(machine, sincePaid, isCalm);
      if (paid && paid.step > machine.shownPayment && sincePaid >= 0) {
        machine.shownPayment = paid.step;
        // Whoever opens the page later does not see all of it once more.
        if (sincePaid < stepsPerSecond / 2) {
          hasPaid = true;
          this.#rain(place, paid.count);
        }
      }
      const shown = isServing ? count : isParty ? (paid?.count ?? 0) : 0;
      this.#write(machine, shown, isParty && !isLit);
    });
    this.#coins.advance(seconds);
    return hasPaid;
  }

  /** Puts something in front of a machine, wherever that looks to. */
  #put(joint: Bone, machine: Machine, x: number, y: number, z: number): void {
    const { place, heading } = machine;
    this.#spot.set(x, y, z).applyAxisAngle(up, heading);
    joint.position.set(
      place.x + this.#spot.x,
      this.#spot.y,
      place.z + this.#spot.z,
    );
    joint.rotation.set(0, heading, 0);
  }

  /** From the top of the tower, in a bow, and right into the hole. */
  #throwBottles(
    machine: Machine,
    { customer, tookAt, count }: MachineState,
    pawns: readonly Pawn[],
    step: number,
  ): void {
    const pawn = customer === undefined ? undefined : pawns[customer];
    machine.bottles.forEach((bottle, index) => {
      // The next one takes off before the machine has swallowed the last one.
      const arrives = tookAt + index * bottleHunt.feedSteps;
      const share = 1 - (arrives - step) / flightSteps;
      const isThere = pawn && findLoad(pawn) + (index === 0 ? 1 : 0) > 0;
      if (!isThere || share < 0 || share > 1 || (index === 0 && count === 0)) {
        return hidePiece(bottle);
      }
      this.#put(bottle, machine, 0, holeY - 0.25, frontZ);
      const { x, y, z } = bottle.position;
      const from = { x: pawn.x, y: 2.7, z: pawn.z };
      bottle.position.set(
        from.x + (x - from.x) * share,
        from.y + (y - from.y) * share + 3.2 * share * (1 - share),
        from.z + (z - from.z) * share,
      );
      bottle.rotation.set(1.6 * share + 5 * (1 - share), machine.heading, 0);
      bottle.scale.setScalar(1.25);
    });
  }

  /** One large coin for everybody to see, and small change for the customer. */
  #pay(machine: Machine, sincePaid: number, isCalm: boolean): void {
    const share = sincePaid / partySteps;
    if (share < 0 || share >= 1) return hidePiece(machine.coin);
    const rise = Math.min(1, share * 5);
    this.#put(machine.coin, machine, 0, signY + 0.85 * rise, 0.2);
    machine.coin.rotation.y += isCalm ? 0 : share * 16;
    machine.coin.scale.setScalar(Math.min(1, rise, 6 * (1 - share)));
  }

  #rain({ x, z, facingX, facingZ }: Place, count: number): void {
    const place = [x + facingX * 0.9, 1, z + facingZ * 0.9] as const;
    const speed = [facingX * 1.6, 3.6, facingZ * 1.6] as const;
    this.#coins.burst(place, Math.min(14, 3 + 2 * count), speed, 1.6);
  }

  /** How many bottles it has taken, large enough for everybody. */
  #write(machine: Machine, value: number, isDark: boolean): void {
    machine.digits.forEach((bones, place) => {
      const digit = Math.floor(value / 10 ** (digitCount - 1 - place)) % 10;
      const isLeading = place < digitCount - 1 && value < 10;
      bones.forEach((bone, segment) => {
        const isOn = !isDark && !isLeading && shapes[digit]?.[segment] === "1";
        if (!isOn) return hidePiece(bone);
        const [x, y] = segments[segment]?.at ?? [0, 0];
        const left = 0.25 + (place - (digitCount - 1) / 2) * 0.56;
        this.#put(bone, machine, left + x, signY + y, signZ);
        bone.scale.setScalar(1);
      });
    });
  }
}

const up = new Vector3(0, 1, 0);
/** On top of it, where no tower of a customer hides it. */
const signY = 2.86;
const signZ = 0.55;

interface Segment {
  readonly at: readonly [x: number, y: number];
  readonly isUpright: boolean;
}

/** From the top, clockwise, and then the one in the middle. */
const segments: readonly Segment[] = [
  { at: [0, 0.26], isUpright: false },
  { at: [0.165, 0.13], isUpright: true },
  { at: [0.165, -0.13], isUpright: true },
  { at: [0, -0.26], isUpright: false },
  { at: [-0.165, -0.13], isUpright: true },
  { at: [-0.165, 0.13], isUpright: true },
  { at: [0, 0], isUpright: false },
];
/** Which of them light up for 0 to 9. */
const shapes = [
  "1111110",
  "0110000",
  "1101101",
  "1111001",
  "0110011",
  "1011011",
  "1011111",
  "1110000",
  "1111111",
  "1111011",
];

function buildSegment(piece: Thing, { isUpright }: Segment): void {
  const [long, wide] = [0.28, 0.085];
  const shape = isUpright ? createPanel(wide, long) : createPanel(long, wide);
  addDecal(piece, shape, flat(palette.neonYellow));
}

function buildBody(body: Thing): void {
  const [wide, deep] = [2.1, 1.3];
  const white = cel("#e6e0cc");
  const case_ = createBox(wide, height, deep, 0.09);
  addPart(body, case_, white, [0, height / 2, 0]);
  const front = deep / 2;
  const panel = createBox(wide - 0.3, 1.36, 0.08, 0.03);
  addPart(body, panel, cel("#3f8a4a"), [0, 1.56, front]);
  const foot = createBox(wide + 0.06, 0.26, deep + 0.08, 0.04);
  addPart(body, foot, cel(palette.iron), [0, 0.13, 0]);
  const flap = createBox(1.1, 0.42, 0.06, 0.02);
  addPart(body, flap, cel(palette.steel), [0, 0.52, front]);
  const slot = createPanel(0.9, 0.09);
  addDecal(body, slot, flat(palette.ink), [0, 0.6, front + 0.04]);
  // The hole, and arrows that say what to do with it.
  const ring = createRing(0.36, 0.08, 8, 26);
  addPart(body, ring, cel(palette.acid), [0, holeY, front + 0.06]);
  addDecal(body, createDisc(0.33, 26), flat("#0f0c16"), [
    0,
    holeY,
    front + 0.07,
  ]);
  const arrow: FlatPoint[] = [
    [0, -0.16],
    [0.34, 0],
    [0, 0.16],
  ];
  for (const side of [-1, 1]) {
    const tip = createCutout(arrow.map(([x, y]) => [x * side, y] as const));
    addDecal(body, tip, flat(palette.bone), [
      -side * 0.86,
      holeY,
      front + 0.06,
    ]);
  }
  buildSign(body);
  // Somebody lost here before.
  const dent = createDisc(0.17, 9);
  addDecal(body, dent, flat("#b9b39c"), [-0.66, 0.42, front + 0.015]);
  const other = createDisc(0.11, 8);
  addDecal(body, other, flat("#b9b39c"), [0.72, 0.36, front + 0.015]);
}

/** Counts along. Next to the number is what it counts. */
function buildSign(body: Object3D): void {
  const front = signZ - 0.07;
  const board = createBox(1.9, 0.78, 0.36, 0.05);
  addPart(body, board, cel(palette.signboard), [0, signY, front - 0.18]);
  const frame = createBox(2, 0.1, 0.42, 0.03);
  addPart(body, frame, cel(palette.acid), [0, signY - 0.39, front - 0.18]);
  const bottle: FlatPoint[] = [
    [-0.09, -0.19],
    [0.09, -0.19],
    [0.09, 0.04],
    [0.035, 0.1],
    [0.035, 0.2],
    [-0.035, 0.2],
    [-0.035, 0.1],
    [-0.09, 0.04],
  ];
  const place = [-0.62, signY, front + 0.02] as const;
  const picture = createCutout(bottle);
  addDecal(body, picture, flat(palette.neonGreen), place).scale.setScalar(1.3);
}

/** Green, because it always works. Nobody knows since when. */
function buildLamp(piece: Thing): void {
  const socket = createCylinder(0.2, 0.22, 0.1, 16);
  addPart(piece, socket, cel(palette.iron), [0, 0.06, 0]);
  addDecal(
    piece,
    createBall(0.17, 14, 10),
    flat(palette.neonGreen),
    [0, 0.2, 0],
  );
}

/** Wherever something disappears with a clonk. */
function buildFlash(piece: Thing): void {
  const star = (size: number) =>
    createCutout(
      Array.from({ length: 20 }, (_, corner): FlatPoint => {
        const angle = (corner / 20) * 2 * Math.PI;
        const reach = corner % 2 ? size * 0.6 : size;
        return [Math.cos(angle) * reach, Math.sin(angle) * reach];
      }),
    );
  addDecal(piece, star(0.82), flat(palette.ink));
  addDecal(piece, star(0.72), flat(palette.acid), [0, 0, 0.01]);
  addDecal(piece, star(0.4), flat(palette.bone), [0, 0, 0.02]);
}

function buildCoin(coin: Thing, radius: number): void {
  const disc = createCylinder(radius, radius, radius * 0.28, 22);
  addPart(coin, disc, cel(palette.acid)).rotation.x = Math.PI / 2;
  const inner = createCylinder(radius * 0.66, radius * 0.66, radius * 0.34, 18);
  addPart(coin, inner, cel("#e0a01c")).rotation.x = Math.PI / 2;
}

/** A round place in front of it, so that nobody has to look for the queue. */
export function buildCounter(plan: Object3D, { counter }: Place): void {
  const mark = addThing(plan, [counter.x, 0.012, counter.z]);
  const paint = flat(palette.acid, { isPulledForward: true });
  const radius = bottleHunt.counterRadius;
  const ring = createRing(radius, 0.07, 4, 40);
  layDown(addDecal(mark, ring, paint)).scale.z = 0.1;
  const shade = flat("#6b5f3c", { isPulledForward: true });
  layDown(addDecal(mark, createDisc(radius - 0.06, 40), shade, [0, -0.004, 0]));
  for (const side of [-1, 1]) {
    const sole = createBlock(0.2, 0.004, 0.42);
    addDecal(mark, sole, paint, [side * 0.22, 0.004, 0]);
  }
}
