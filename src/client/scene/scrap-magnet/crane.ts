import { type Bone, MathUtils, Matrix4, Vector3 } from "three";
import {
  scrapMagnet as rules,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import type { ShownMagnet } from "../../minigames/scrap-magnet/shown-magnet.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  layDown,
  type Position,
  type Thing,
} from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createDisc,
  createRing,
} from "../shapes/geometries.ts";

/** Around this point, the boom turns, and it goes up and down. */
const pivot: Position = [1.2, 2.1, -8.4];
const boomLength = 15.4;
/** From the deck of the magnet up to the hook, so that a figure fits below. */
const hookHeight = 2.45;
const up = new Vector3(0, 1, 0);

/** A crane that stands behind the yard, with the magnet and its operators. */
export class Crane {
  readonly #magnet: Bone;
  readonly #cable: Bone;
  readonly #boom: Bone;
  readonly #cab: Bone;
  readonly #aim: Bone;
  readonly #readyAim: Bone;
  readonly #danger: Bone;
  readonly #tip = new Vector3();
  readonly #hook = new Vector3();
  readonly #along = new Vector3();
  readonly #across = new Vector3();
  readonly #above = new Vector3();
  readonly #turn = new Matrix4();
  /** How far it lags behind while it drives, in radians. */
  #slantX = 0;
  #slantZ = 0;

  constructor(pieces: Pieces, yard: Scrapyard) {
    const reach = yard.magnetRadius;
    this.#danger = pieces.add((mark) => buildDanger(mark, reach));
    this.#aim = pieces.add((mark) => buildAim(mark, reach, palette.bone));
    this.#readyAim = pieces.add((mark) => buildAim(mark, reach, palette.acid));
    this.#magnet = pieces.add((magnet) => buildMagnet(magnet, reach - 0.38));
    this.#cable = pieces.add((cable) => {
      const shape = createCylinder(0.045, 0.045, 1, 8);
      addPart(cable, shape, cel(palette.ink), [0, 0.5, 0]);
    });
    this.#boom = pieces.add(buildBoom);
    this.#cab = pieces.add(buildCab);
  }

  /** Where a figure stands that rides on the magnet. */
  placeRider(place: Vector3, offset: number): void {
    place.set(offset, rules.plateHeight, 0);
    place.applyQuaternion(this.#magnet.quaternion).add(this.#magnet.position);
  }

  show(
    { x, y, z, danger, age }: ShownMagnet,
    speed: { readonly x: number; readonly z: number },
    seconds: number,
  ): void {
    const share = 1 - Math.exp(-7 * seconds);
    this.#slantX = MathUtils.lerp(this.#slantX, speed.x * 0.022, share);
    this.#slantZ = MathUtils.lerp(this.#slantZ, speed.z * 0.022, share);
    // At first it only trembles, so that everybody looks up.
    const tremble = age < 5 ? Math.sin(age * 5) * 0.03 : 0;
    this.#magnet.position.set(x + tremble, y, z);
    this.#magnet.rotation.set(-this.#slantZ, 0, this.#slantX);
    this.#hook.set(0, rules.plateHeight + hookHeight, 0);
    this.#hook.applyQuaternion(this.#magnet.quaternion);
    this.#hook.add(this.#magnet.position);
    this.#showBoom();
    this.#showAim(x, z, danger, age);
  }

  /** The tip has to be right above the hook, wherever that is. */
  #showBoom(): void {
    const [pivotX, pivotY, pivotZ] = pivot;
    const wayX = this.#hook.x - pivotX;
    const wayZ = this.#hook.z - pivotZ;
    const distance = Math.hypot(wayX, wayZ);
    const height = Math.sqrt(Math.max(1, boomLength ** 2 - distance ** 2));
    this.#tip.set(this.#hook.x, pivotY + height, this.#hook.z);
    this.#cable.position.copy(this.#hook);
    this.#cable.scale.set(1, this.#tip.y - this.#hook.y, 1);
    this.#along.set(wayX, height, wayZ).normalize();
    this.#across.crossVectors(this.#along, up).normalize();
    this.#above.crossVectors(this.#across, this.#along);
    this.#turn.makeBasis(this.#along, this.#above, this.#across);
    this.#boom.position.set(...pivot);
    this.#boom.quaternion.setFromRotationMatrix(this.#turn);
    this.#cab.position.set(pivotX, 0, pivotZ);
    this.#cab.rotation.y = Math.atan2(-wayZ, wayX);
  }

  /**
   * The ring on the ground says exactly what the magnet takes: yellow if it can
   * fall at any time, red as soon as it does.
   */
  #showAim(x: number, z: number, danger: number, age: number): void {
    const { fall, hold } = rules;
    const isFalling = danger > 0 && age < fall + hold;
    const isReady = danger === 0;
    for (const [joint, isShown] of [
      [this.#readyAim, isReady],
      [this.#aim, !isReady],
      [this.#danger, isFalling],
    ] as const) {
      if (!isShown) {
        hidePiece(joint);
        continue;
      }
      joint.position.set(x, 0, z);
      joint.scale.setScalar(1);
    }
    // Full in the moment in which it is down.
    if (isFalling) this.#danger.scale.set(danger, 1, danger);
  }
}

function buildMagnet(magnet: Thing, radius: number): void {
  const { plateHeight } = rules;
  const add = (size: number, height: number, y: number, color: string) => {
    const shape = createCylinder(size, size, height, 36);
    addPart(magnet, shape, cel(color), [0, y, 0]);
  };
  add(radius * 0.93, 0.12, 0.06, palette.steel);
  add(radius, plateHeight - 0.16, plateHeight / 2 + 0.02, palette.red);
  add(radius * 0.9, 0.06, plateHeight - 0.03, "#7d3026");
  for (let bolt = 0; bolt < 14; bolt++) {
    const angle = (bolt / 14) * 2 * Math.PI;
    const place: Position = [
      Math.cos(angle) * (radius + 0.02),
      plateHeight / 2,
      Math.sin(angle) * (radius + 0.02),
    ];
    const part = addPart(
      magnet,
      createBox(0.1, plateHeight - 0.12, 0.17, 0.02),
      cel(bolt % 2 ? palette.bone : palette.darkRust),
      place,
    );
    part.rotation.y = -angle;
  }
  const hook = new Vector3(0, plateHeight + hookHeight, 0);
  // None of them in front of the face.
  for (const angle of [0.5, 2.64, -Math.PI / 2]) {
    const foot = new Vector3(
      Math.cos(angle) * radius * 0.92,
      plateHeight,
      Math.sin(angle) * radius * 0.92,
    );
    addRod(magnet, foot, hook, 0.035, cel(palette.iron));
  }
  const block = createBox(0.34, 0.3, 0.26, 0.05);
  addPart(magnet, block, cel(palette.acid), hook.toArray());
}

function buildAim(mark: Thing, radius: number, color: string): void {
  for (const [thickness, paint, height] of [
    [0.085, palette.ink, 0.012],
    [0.05, color, 0.018],
  ] as const) {
    const shape = createRing(radius, thickness, 6, 48);
    const ring = addDecal(mark, shape, flat(paint), [0, height, 0]);
    layDown(ring).scale.z = 0.05;
  }
  for (const turn of [0, 1, 2, 3]) {
    const angle = (turn * Math.PI) / 2 + Math.PI / 4;
    const notch = createDisc(0.17, 3);
    const place: Position = [
      Math.cos(angle) * (radius - 0.2),
      0.02,
      Math.sin(angle) * (radius - 0.2),
    ];
    const part = layDown(addDecal(mark, notch, flat(color), place));
    // They point to the middle.
    part.rotation.z = -angle + Math.PI;
  }
}

function buildDanger(mark: Thing, radius: number): void {
  const disc = createDisc(radius, 48);
  layDown(addDecal(mark, disc, flat("#d8321c"), [0, 0.008, 0]));
}

/** A lattice along x, wide at its foot and narrow at its tip. */
function buildBoom(boom: Thing): void {
  const paint = cel(palette.acid);
  const bays = 13;
  const cornerAt = (bay: number, corner: number) => {
    const share = bay / bays;
    const width = 0.42 * (1 - 0.62 * share);
    const x = share * boomLength;
    if (corner === 2) return new Vector3(x, width * 1.1, 0);
    return new Vector3(x, -width * 0.6, corner === 0 ? -width : width);
  };
  for (const corner of [0, 1, 2]) {
    const from = cornerAt(0, corner);
    addRod(boom, from, cornerAt(bays, corner), 0.06, paint);
    for (let bay = 0; bay < bays; bay++) {
      const other = (corner + 1) % 3;
      const [first, second] = bay % 2 ? [corner, other] : [other, corner];
      const [low, high] = [cornerAt(bay, first), cornerAt(bay + 1, second)];
      addRod(boom, low, high, 0.032, paint);
    }
  }
  const wheel = createCylinder(0.26, 0.26, 0.2, 18);
  const place: Position = [boomLength, 0, 0];
  addPart(boom, wheel, cel(palette.iron), place).rotation.x = Math.PI / 2;
}

/** Looks along x, as the boom does. */
function buildCab(cab: Thing): void {
  const yellow = cel(palette.acid);
  const dark = cel(palette.rubber);
  addPart(cab, createBox(3, 0.6, 2.7, 0.08), dark, [0, 0.4, 0]);
  const drum = createCylinder(0.95, 1.05, 0.3, 28);
  addPart(cab, drum, cel(palette.iron), [0, 0.82, 0]);
  addPart(cab, createBox(2.5, 1.35, 1.7, 0.08), yellow, [-0.6, 1.62, 0]);
  const weight = createBox(0.6, 1.1, 1.9, 0.06);
  addPart(cab, weight, cel(palette.slate), [-2, 1.55, 0]);
  const cabin = createBox(1.05, 1.3, 0.85, 0.08);
  addPart(cab, cabin, yellow, [0.55, 2.2, 1.05]);
  const window = createBox(0.07, 0.75, 0.62, 0.02);
  addPart(cab, window, cel(palette.navy), [1.08, 2.4, 1.05]);
  const side = createBox(0.72, 0.68, 0.05, 0.02);
  addPart(cab, side, cel(palette.navy), [0.56, 2.42, 1.48]);
  const pipe = createCylinder(0.09, 0.09, 0.9, 12);
  addPart(cab, pipe, cel(palette.iron), [-1.35, 2.65, -0.45]);
}
