import { type Bone, type Object3D } from "three";
import {
  bottleHunt,
  counterFromZ,
  counterToZ,
  type MachineState,
} from "../../../shared/minigames/bottle-hunt.ts";
import { type Obstacle, stepsPerSecond } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { cloud, Debris } from "../minigame/debris.ts";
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

const height = 2.75;
const holeY = 1.42;
const coinCount = 5;
const coinSeconds = 0.7;

interface Machine {
  readonly place: Obstacle;
  readonly body: Bone;
  readonly green: Bone;
  readonly red: Bone;
  readonly stuck: Bone;
  readonly kicks: readonly Bone[];
  readonly coins: { joint: Bone; age: number; x: number }[];
  nextCoin: number;
  shownStreak: number;
  shownKick: number;
}

/** They take bottles, their time, and offense. */
export class Machines {
  readonly #machines: readonly Machine[];
  readonly #smoke: Debris;
  #sinceSmoke = 0;

  constructor(pieces: Pieces, places: readonly Obstacle[]) {
    this.#machines = places.map((place) => ({
      place,
      body: pieces.add(buildBody),
      green: pieces.add((piece) => buildLight(piece, "#6fbf3a", false)),
      red: pieces.add((piece) => buildLight(piece, palette.red, true)),
      stuck: pieces.add((piece) => buildBottle(piece, 0)),
      kicks: Array.from({ length: bottleHunt.kicksNeeded }, () =>
        pieces.add(buildBoot),
      ),
      coins: Array.from({ length: coinCount }, () => ({
        joint: pieces.add(buildCoin),
        age: Infinity,
        x: 0,
      })),
      nextCoin: 0,
      shownStreak: 0,
      shownKick: 0,
    }));
    this.#smoke = new Debris(pieces, {
      shapes: [cloud(0.2, "#6a6474"), cloud(0.15, "#8a8494")],
      count: 14,
      life: 1.1,
      gravity: -0.9,
      size: [0.5, 1.4],
    });
  }

  /** @returns whether somebody has just kicked one of them. */
  show(
    states: readonly MachineState[],
    step: number,
    seconds: number,
    isCalm: boolean,
  ): boolean {
    this.#sinceSmoke += seconds;
    const isPuffing = this.#sinceSmoke > 0.16 && !isCalm;
    if (isPuffing) this.#sinceSmoke = 0;
    let isKicked = false;
    this.#machines.forEach((machine, index) => {
      const state = states[index];
      if (!state) return;
      const { kicksLeft, kickedAt = -Infinity, streak } = state;
      if (kickedAt > machine.shownKick) {
        machine.shownKick = kickedAt;
        isKicked = step - kickedAt < stepsPerSecond;
      }
      if (streak > machine.shownStreak) throwCoin(machine);
      machine.shownStreak = streak;
      const { x, z, halfDepth } = machine.place;
      const front = z + halfDepth;
      const isJammed = kicksLeft > 0;
      const sinceKick = Math.max(0, step - kickedAt) / stepsPerSecond;
      const jolt = isCalm ? 0 : Math.exp(-7 * sinceKick) * Math.sin(step * 2.6);
      const isWorking = state.customer !== undefined && !isJammed;
      const hum = isCalm || !isWorking ? 0 : 0.012 * Math.sin(step * 2.1);
      machine.body.position.set(x + hum, 0, z);
      machine.body.rotation.set(-0.05 * Math.abs(jolt), 0, 0.05 * jolt);
      for (const [light, isOn] of [
        [machine.green, !isJammed],
        [machine.red, isJammed],
      ] as const) {
        light.position.set(x, height + 0.06, z);
        light.scale.setScalar(isOn ? 1 : 0);
      }
      machine.red.rotation.y = isCalm ? 0 : step * 0.3;
      if (isJammed) {
        machine.stuck.position.set(x, holeY, front + 0.02 + 0.05 * jolt);
        machine.stuck.rotation.set(1.2, 0, 0.3 + 0.3 * jolt);
        machine.stuck.scale.setScalar(1);
      } else hidePiece(machine.stuck);
      machine.kicks.forEach((boot, kick) => {
        const aside = (kick - (machine.kicks.length - 1) / 2) * 0.62;
        const beat = isCalm ? 0 : 0.06 * Math.sin(step * 0.5 + kick);
        boot.position.set(x + aside, height + 0.86 + beat, z + 0.5);
        boot.scale.setScalar(kick < kicksLeft ? 1 : 0);
      });
      for (const coin of machine.coins) {
        coin.age += seconds;
        const share = coin.age / coinSeconds;
        if (share >= 1) {
          hidePiece(coin.joint);
          continue;
        }
        coin.joint.position.set(
          x + coin.x * share,
          holeY + 0.5 + 2.4 * share - 1.6 * share ** 2,
          front + 0.2 + 0.3 * share,
        );
        coin.joint.rotation.y = share * 14;
        coin.joint.scale.setScalar(Math.min(1, 4 * (1 - share)));
      }
      if (isPuffing && isJammed) {
        this.#smoke.burst([x, holeY + 0.3, front], 1, [0, 0.9, 0.5], 0.4);
      }
    });
    this.#smoke.advance(seconds);
    return isKicked;
  }
}

function throwCoin(machine: Machine): void {
  const coin = machine.coins[machine.nextCoin];
  machine.nextCoin = (machine.nextCoin + 1) % coinCount;
  if (!coin) return;
  coin.age = 0;
  coin.x = ((machine.nextCoin * 7) % 5) * 0.3 - 0.6;
}

function buildBody(body: Thing): void {
  const [wide, deep] = [2.2, 1.36];
  const white = cel("#e6e0cc");
  const case_ = createBox(wide, height, deep, 0.09);
  addPart(body, case_, white, [0, height / 2, 0]);
  const front = deep / 2;
  const panel = createBox(wide - 0.3, 1.5, 0.08, 0.03);
  addPart(body, panel, cel("#3f8a4a"), [0, 1.62, front]);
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
  buildSign(body, front);
  // Somebody lost here before.
  const dent = createDisc(0.17, 9);
  addDecal(body, dent, flat("#b9b39c"), [-0.66, 0.42, front + 0.015]);
  const other = createDisc(0.11, 8);
  addDecal(body, other, flat("#b9b39c"), [0.72, 0.36, front + 0.015]);
}

/** A bottle turns into money. No words, so that no font is needed. */
function buildSign(body: Object3D, front: number): void {
  const board = createBox(1.7, 0.52, 0.12, 0.03);
  addPart(body, board, cel(palette.signboard), [0, 2.32, front + 0.02]);
  const z = front + 0.09;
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
  addDecal(body, createCutout(bottle), flat(palette.neonGreen), [
    -0.5,
    2.32,
    z,
  ]);
  const arrow: FlatPoint[] = [
    [-0.2, -0.04],
    [0.04, -0.04],
    [0.04, -0.12],
    [0.2, 0],
    [0.04, 0.12],
    [0.04, 0.04],
    [-0.2, 0.04],
  ];
  addDecal(body, createCutout(arrow), flat(palette.bone), [0, 2.32, z]);
  addDecal(body, createDisc(0.17, 20), flat(palette.neonYellow), [
    0.5,
    2.32,
    z,
  ]);
  const inner = createRing(0.12, 0.016, 4, 20);
  addDecal(body, inner, flat(palette.ink), [0.5, 2.32, z + 0.005]);
}

function buildLight(piece: Thing, color: string, isAlarm: boolean): void {
  const socket = createCylinder(0.2, 0.22, 0.1, 16);
  addPart(piece, socket, cel(palette.iron), [0, 0.02, 0]);
  addDecal(piece, createBall(0.16, 14, 10), flat(color), [0, 0.16, 0]);
  if (!isAlarm) return;
  for (const turn of [0, Math.PI / 2]) {
    const burst = Array.from({ length: 16 }, (_, corner) => {
      const angle = (corner / 16) * 2 * Math.PI;
      const reach = corner % 2 ? 0.24 : 0.42;
      return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
    });
    const star = addDecal(
      piece,
      createCutout(burst),
      flat("#ff7a3a"),
      [0, 0.18, 0],
    );
    star.rotation.y = turn;
  }
}

/** One for every kick that is still needed. */
function buildBoot(boot: Thing): void {
  const shape = (grow: number): FlatPoint[] =>
    (
      [
        [-0.17, 0.27],
        [0.07, 0.27],
        [0.08, 0.02],
        [0.26, -0.06],
        [0.28, -0.24],
        [-0.17, -0.24],
      ] as const
    ).map(([x, y]) => [
      x + Math.sign(x - 0.03) * grow,
      y + Math.sign(y) * grow,
    ]);
  addDecal(boot, createCutout(shape(0.09)), flat(palette.ink));
  addDecal(boot, createCutout(shape(0.045)), flat(palette.bone), [0, 0, 0.01]);
  addDecal(boot, createCutout(shape(0)), flat(palette.red), [0, 0, 0.02]);
  const sole = createPanel(0.46, 0.07);
  addDecal(boot, sole, flat(palette.ink), [0.055, -0.21, 0.03]);
}

function buildCoin(coin: Thing): void {
  const disc = createCylinder(0.19, 0.19, 0.05, 18);
  addPart(coin, disc, cel(palette.acid)).rotation.x = Math.PI / 2;
  const inner = createCylinder(0.12, 0.12, 0.06, 14);
  addPart(coin, inner, cel(palette.sand)).rotation.x = Math.PI / 2;
}

/** Yellow lines on the ground, as if anybody had ever queued here. */
export function buildCounter(plan: Object3D, { x, halfWidth }: Obstacle): void {
  const mark = addThing(plan, [x, 0.012, 0]);
  const paint = flat(palette.acid, { isPulledForward: true });
  const lay = (wide: number, deep: number, left: number, z: number) =>
    layDown(addDecal(mark, createPanel(wide, deep), paint, [left, 0, z]));
  const depth = counterToZ - counterFromZ;
  for (const side of [-1, 1]) {
    lay(0.09, depth, side * (halfWidth - 0.1), counterFromZ + depth / 2);
  }
  lay(2 * halfWidth - 0.11, 0.09, 0, counterToZ);
  for (const side of [-1, 1]) {
    const step = createBlock(0.16, 0.004, 0.36);
    addDecal(mark, step, paint, [side * 0.2, 0, counterFromZ + 0.7]);
  }
}
