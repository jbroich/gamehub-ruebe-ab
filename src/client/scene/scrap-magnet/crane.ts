import { type Bone, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import {
  type Magnet,
  scrapMagnet as rules,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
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
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createDisc,
  createRing,
} from "../shapes/geometries.ts";

/** Around this point, the boom turns, and it goes up and down. */
const pivot = { x: 1.2, y: 2.1, behind: 5.1 } as const;
const boomLength = 16.6;
/** From the deck of the magnet up to the hook, so that a figure fits below. */
const hookHeight = 2.45;
const plateRadius = 1.2;
/** The battery, all around the edge. */
const lampCount = 16;
/** So many rings run towards the middle while the current is on. */
const waveCount = 3;
const waveSteps = 26;
const up = new Vector3(0, 1, 0);

/** Only the magnet matters, not what it hangs on. */
const craneTone = createTone("surroundings", "#7a5a50");

/** A crane that stands behind the yard, with the magnet and its operators. */
export class Crane {
  readonly #reach: number;
  readonly #pivotZ: number;
  readonly #magnet: Bone;
  readonly #lamps: readonly Bone[];
  readonly #redLamps: readonly Bone[];
  readonly #glow: Bone;
  readonly #waves: readonly Bone[];
  readonly #cable: Bone;
  readonly #boom: Bone;
  readonly #cab: Bone;
  readonly #offAim: Bone;
  readonly #onAim: Bone;
  readonly #tip = new Vector3();
  readonly #hook = new Vector3();
  readonly #along = new Vector3();
  readonly #across = new Vector3();
  readonly #above = new Vector3();
  readonly #turn = new Matrix4();
  /** How far it lags behind while it drives, in radians. */
  #slantX = 0;
  #slantZ = 0;

  constructor(pieces: Pieces, { plan }: Scrapyard) {
    this.#reach = plan.reach;
    this.#pivotZ = -plan.halfDepth - pivot.behind;
    this.#offAim = pieces.add((mark) => buildAim(mark, palette.bone));
    this.#onAim = pieces.add((mark) => buildAim(mark, palette.acid));
    this.#waves = Array.from({ length: waveCount }, () =>
      pieces.add((mark) => addFlatRing(mark, palette.neonBlue, 0.05, 0.02)),
    );
    this.#magnet = pieces.add(buildMagnet);
    const buildLamps = (color: string) =>
      Array.from({ length: lampCount }, () =>
        pieces.add((lamp) => {
          addPart(lamp, createBox(0.1, 0.2, 0.26, 0.03), flat(color));
        }),
      );
    this.#lamps = buildLamps(palette.acid);
    this.#redLamps = buildLamps(palette.red);
    this.#cable = pieces.add((cable) => {
      const shape = createCylinder(0.045, 0.045, 1, 8);
      addPart(cable, shape, cel(palette.ink), [0, 0.5, 0]);
    });
    this.#boom = pieces.add((boom) => buildBoom(giveTone(boom, craneTone)));
    this.#cab = pieces.add((cab) => buildCab(giveTone(cab, craneTone)));
    this.#glow = pieces.add((glow) => {
      const cone = createCylinder(plateRadius / plan.reach, 0.96, 1, 40);
      // Everybody in there still has to look like themselves.
      const light = flat(palette.neonBlue, { opacity: 0.09 });
      addDecal(glow, cone, light, [0, 0.5, 0]);
    });
  }

  /** Where a figure stands that rides on the magnet. */
  placeRider(place: Vector3, offset: number): void {
    place.set(offset, rules.plateHeight, 0);
    this.placeBelow(place);
  }

  /** From a place on the magnet to the same place in the yard. */
  placeBelow(place: Vector3): Vector3 {
    return place
      .applyQuaternion(this.#magnet.quaternion)
      .add(this.#magnet.position);
  }

  show(
    magnet: Magnet,
    speed: { readonly x: number; readonly z: number },
    step: number,
    seconds: number,
  ): void {
    const { x, y, z, onSteps, isPulling } = magnet;
    const share = 1 - Math.exp(-7 * seconds);
    this.#slantX = MathUtils.lerp(this.#slantX, speed.x * 0.022, share);
    this.#slantZ = MathUtils.lerp(this.#slantZ, speed.z * 0.022, share);
    // With the current on, all of it trembles.
    const tremble = onSteps > 0 ? Math.sin(step * 2.6) * 0.014 : 0;
    this.#magnet.position.set(x + tremble, y, z);
    this.#magnet.rotation.set(-this.#slantZ, 0, this.#slantX);
    this.#hook.set(0, rules.plateHeight + hookHeight, 0);
    this.placeBelow(this.#hook);
    this.#showBattery(magnet, step);
    this.#showBoom();
    const isBlinking = onSteps > 0 && !isPulling && step % 4 < 2;
    const isOn = isPulling || isBlinking;
    for (const [aim, isShown] of [
      [this.#onAim, isOn],
      [this.#offAim, !isOn],
    ] as const) {
      if (!isShown) {
        hidePiece(aim);
        continue;
      }
      aim.position.set(x, 0, z);
      aim.scale.set(this.#reach, 1, this.#reach);
    }
    this.#showCurrent(magnet, step);
  }

  /** The rings run in the direction in which everybody is pulled. */
  #showCurrent({ x, y, z, isPulling }: Magnet, step: number): void {
    this.#waves.forEach((wave, index) => {
      if (!isPulling) return hidePiece(wave);
      const share = (step / waveSteps + index / waveCount) % 1;
      const size = this.#reach * (1 - share * 0.85);
      wave.position.set(x, 0, z);
      wave.scale.set(size, 1, size);
    });
    if (!isPulling) return hidePiece(this.#glow);
    this.#glow.position.set(x, 0.02, z);
    this.#glow.scale.set(this.#reach, y, this.#reach);
  }

  #showBattery({ battery, isDrained }: Magnet, step: number): void {
    const litCount = Math.ceil(battery * lampCount - 0.01);
    for (const [lamps, isUsed] of [
      [this.#lamps, !isDrained],
      [this.#redLamps, isDrained],
    ] as const) {
      lamps.forEach((lamp, index) => {
        // Whoever has drained it sees that from every side.
        const isLit = isDrained ? step % 12 < 7 : index < litCount;
        if (!isUsed || !isLit) return hidePiece(lamp);
        // Begins in front, and gets less from both sides.
        const side = index % 2 ? 1 : -1;
        const angle =
          Math.PI / 2 + (side * Math.ceil(index / 2) * 2 * Math.PI) / lampCount;
        const reach = plateRadius + 0.03;
        lamp.position.set(
          Math.cos(angle) * reach,
          rules.plateHeight / 2 + 0.02,
          Math.sin(angle) * reach,
        );
        this.placeBelow(lamp.position);
        lamp.rotation.set(0, -angle, 0);
        lamp.scale.setScalar(1);
      });
    }
  }

  /** The tip has to be right above the hook, wherever that is. */
  #showBoom(): void {
    const wayX = this.#hook.x - pivot.x;
    const wayZ = this.#hook.z - this.#pivotZ;
    const distance = Math.hypot(wayX, wayZ);
    const height = Math.sqrt(Math.max(1, boomLength ** 2 - distance ** 2));
    this.#tip.set(this.#hook.x, pivot.y + height, this.#hook.z);
    this.#cable.position.copy(this.#hook);
    this.#cable.scale.set(1, this.#tip.y - this.#hook.y, 1);
    this.#along.set(wayX, height, wayZ).normalize();
    this.#across.crossVectors(this.#along, up).normalize();
    this.#above.crossVectors(this.#across, this.#along);
    this.#turn.makeBasis(this.#along, this.#above, this.#across);
    this.#boom.position.set(pivot.x, pivot.y, this.#pivotZ);
    this.#boom.quaternion.setFromRotationMatrix(this.#turn);
    this.#cab.position.set(pivot.x, 0, this.#pivotZ);
    this.#cab.rotation.y = Math.atan2(-wayZ, wayX);
  }
}

/** Sparks between the magnet and whoever it pulls at. */
export class Bolts {
  readonly #joints: readonly Bone[];
  readonly #way = new Vector3();
  readonly #spin = new Quaternion();
  #used = 0;

  constructor(pieces: Pieces, count: number) {
    this.#joints = Array.from({ length: count }, (_, index) =>
      pieces.add((bolt) => buildBolt(bolt, index)),
    );
  }

  hideAll(): void {
    this.#used = 0;
    for (const joint of this.#joints) hidePiece(joint);
  }

  /** Has to be called for every frame in which it is to be seen. */
  show(from: Vector3, to: Vector3, step: number): void {
    const joint = this.#joints[this.#used++];
    if (!joint) return;
    this.#way.copy(to).sub(from);
    joint.position.copy(from);
    joint.scale.set(1, this.#way.length(), 1);
    joint.quaternion.setFromUnitVectors(up, this.#way.normalize());
    // Never the same one twice.
    this.#spin.setFromAxisAngle(up, Math.floor(step / 2) * 2.4 + this.#used);
    joint.quaternion.multiply(this.#spin);
  }
}

/** One meter long, and never straight. */
function buildBolt(bolt: Thing, number: number): void {
  const corners = [0, 0.13, -0.1, 0.12, -0.14, 0].map(
    (x, index) => new Vector3(number % 2 ? x : -x, index / 5, 0),
  );
  for (const [index, corner] of corners.slice(1).entries()) {
    const before = corners[index] ?? corner;
    addRod(bolt, before, corner, 0.03, flat(palette.acid));
  }
}

/** The brightest thing in the yard, because everything depends on where it is. */
function buildMagnet(magnet: Thing): void {
  const { plateHeight } = rules;
  const add = (size: number, height: number, y: number, color: string) => {
    const shape = createCylinder(size, size, height, 36);
    addPart(magnet, shape, cel(color), [0, y, 0]);
  };
  add(plateRadius * 0.93, 0.12, 0.06, palette.steel);
  add(plateRadius, plateHeight - 0.16, plateHeight / 2 + 0.02, palette.acid);
  add(plateRadius * 0.9, 0.06, plateHeight - 0.03, "#f3dc6a");
  // Behind the lamps, so that everybody sees how many are missing.
  add(plateRadius + 0.015, 0.22, plateHeight / 2 + 0.02, palette.signboard);
  const hook = new Vector3(0, plateHeight + hookHeight, 0);
  // None of them in front of the face.
  for (const angle of [0.5, 2.64, -Math.PI / 2]) {
    const foot = new Vector3(
      Math.cos(angle) * plateRadius * 0.92,
      plateHeight,
      Math.sin(angle) * plateRadius * 0.92,
    );
    addRod(magnet, foot, hook, 0.035, cel(palette.iron));
  }
  const block = createBox(0.34, 0.3, 0.26, 0.05);
  addPart(magnet, block, cel(palette.acid), hook.toArray());
}

/** One meter wide on every side, so that it gets as large as it has to. */
function addFlatRing(
  mark: Thing,
  color: string,
  thickness: number,
  height: number,
): void {
  const shape = createRing(1, thickness / 2, 6, 56);
  const ring = addDecal(mark, shape, flat(color), [0, height, 0]);
  layDown(ring).scale.z = 0.05;
}

/** Exactly as far as the magnet reaches. */
function buildAim(mark: Thing, color: string): void {
  addFlatRing(mark, palette.ink, 0.075, 0.012);
  addFlatRing(mark, color, 0.045, 0.018);
  for (const turn of [0, 1, 2, 3]) {
    const angle = (turn * Math.PI) / 2 + Math.PI / 4;
    const place: Position = [
      Math.cos(angle) * 0.89,
      0.02,
      Math.sin(angle) * 0.89,
    ];
    const notch = addDecal(mark, createDisc(0.08, 3), flat(color), place);
    // They point to the middle.
    layDown(notch).rotation.z = -angle + Math.PI;
  }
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
