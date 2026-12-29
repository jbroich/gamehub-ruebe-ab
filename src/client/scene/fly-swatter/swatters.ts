import { type Bone, MathUtils, Quaternion, Vector3 } from "three";
import {
  findStrikeEnd,
  flySwatter,
  readSwatter,
} from "../../../shared/minigames/fly-swatter.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  layDown,
  type Part,
  type Thing,
} from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCylinder,
  createRing,
} from "../shapes/geometries.ts";

const { reach, strike, stuck, sting } = flySwatter;
/** How high it hovers above the cake. */
const hoverHeight = 0.8;
const highest = 1.6;
const up = new Vector3(0, 1, 0);

interface Swatter {
  readonly head: Bone;
  readonly pole: Bone;
  readonly ring: Bone;
  readonly balloon: Bone;
  /** From 0 to 1, how swollen the hand is. */
  swelling: number;
}

/** A head on a very long pole, a ring on the cake, and sometimes a balloon. */
export class SwatterShow {
  readonly #swatters: readonly Swatter[];
  readonly #own: number;
  readonly #way = new Vector3();
  readonly #end = new Vector3();
  readonly #turn = new Quaternion();
  #beat = 0;

  /** @param own Its ring comes from the frame, and nobody needs two of them. */
  constructor(
    pieces: Pieces,
    colors: readonly string[],
    skins: readonly string[],
    own: number,
  ) {
    this.#own = own;
    this.#swatters = colors.map((color, position) => ({
      head: pieces.add((head) => buildHead(head, color)),
      pole: pieces.add((pole) => {
        const stick = createCylinder(0.045, 0.06, 1, 10);
        addPart(pole, stick, cel("#d9b679"), [0, 0.5, 0]);
      }),
      ring: pieces.add((ring) => buildRing(ring, color)),
      balloon: pieces.add((hand) =>
        buildBalloon(hand, skins[position] ?? palette.red),
      ),
      swelling: 0,
    }));
  }

  advance(seconds: number): void {
    this.#beat += seconds;
  }

  /** @param hand Where the fist is that holds it. */
  show(position: number, pawn: Pawn, hand: Vector3, seconds: number): void {
    const swatter = this.#swatters[position];
    if (!swatter) return;
    const { head, pole, ring, balloon } = swatter;
    const { swollen } = readSwatter(pawn);
    const { x, z } = pawn;
    const wobble = 0.04 * Math.sin(this.#beat * 2.1 + position);
    const { height, tilt } = findPose(pawn);
    // Whoever has a balloon for a hand holds it with the tips of the fingers.
    const droop = swollen > 0 ? 0.3 + 0.12 * Math.sin(this.#beat * 9) : 0;
    const y = Math.max(0.05, height + (height > 0.5 ? wobble - droop : 0));
    head.position.set(x, y, z);
    const way = this.#way.set(x - hand.x, 0, z - hand.z);
    head.rotation.set(tilt, Math.atan2(way.x, way.z), 0, "YXZ");
    // From the fist to where the handle of the head begins.
    const back = this.#end.set(0, 0.03, -reach * 1.2);
    back.applyQuaternion(this.#turn.setFromEuler(head.rotation));
    back.add(head.position);
    pole.position.copy(hand);
    way.copy(back).sub(hand);
    pole.scale.set(1, Math.max(0.1, way.length()), 1);
    pole.quaternion.setFromUnitVectors(up, way.normalize());
    if (position === this.#own) hidePiece(ring);
    else {
      ring.position.set(x, 0.014, z);
      ring.scale.setScalar(1);
    }
    const isStung = swollen > 0 || readSwatter(pawn).outcome === "STUNG";
    const goal = isStung && swollen !== 1 ? 1 : 0;
    // It fills up quickly, and the air goes out even more quickly.
    const rate = goal ? 6 : 14;
    swatter.swelling +=
      (goal - swatter.swelling) * (1 - Math.exp(-rate * seconds));
    if (swatter.swelling < 0.03) return hidePiece(balloon);
    const throb = 1 + 0.07 * Math.sin(this.#beat * 11);
    const isEnding = swollen > 0 && swollen < sting.steps * 0.2;
    const flutter = isEnding ? 0.12 * Math.sin(this.#beat * 40) : 0;
    balloon.position.copy(hand).y += 0.12;
    balloon.rotation.set(flutter, Math.atan2(way.x, way.z), flutter);
    balloon.scale.setScalar(swatter.swelling * throb);
  }
}

/** How high the head is, and how far its front points up. */
function findPose(pawn: Pawn): { height: number; tilt: number } {
  const { strike: age, outcome } = readSwatter(pawn);
  if (age === 0) return { height: hoverHeight, tilt: -0.12 };
  const { falls, lies } = strike;
  if (age <= falls) {
    const share = age / falls;
    // Up a bit, and then down as quickly as anybody can.
    const height =
      share < 0.4
        ? MathUtils.lerp(hoverHeight, highest, share / 0.4)
        : MathUtils.lerp(highest, 0.06, ((share - 0.4) / 0.6) ** 2);
    return { height, tilt: -0.75 * (1 - share) };
  }
  const since = age - falls;
  if (outcome === "BLOCKED") {
    const share = since / flySwatter.clash.steps;
    const jump = Math.sin(Math.PI * Math.min(1, share * 1.3)) * 1.1;
    return {
      height: MathUtils.lerp(0.35, hoverHeight, share) + jump,
      tilt: -0.9 * Math.sin(Math.PI * share),
    };
  }
  if (outcome === "MISS") {
    // It is stuck, and then it comes out with a plop.
    const pull = stuck - 7;
    if (since < pull) {
      const tug = 0.09 * Math.max(0, Math.sin(since * 0.9));
      return { height: 0.05 + tug * 0.5, tilt: 0.1 - 2.4 * tug };
    }
    const share = (since - pull) / 7;
    const jump = Math.sin(Math.PI * share) * 0.8;
    return { height: hoverHeight * share + jump, tilt: -0.5 * jump };
  }
  if (since < lies) return { height: 0.06, tilt: 0 };
  const end = findStrikeEnd(outcome) - falls - lies;
  const share = MathUtils.smoothstep((since - lies) / end, 0, 1);
  return { height: 0.06 + (hoverHeight - 0.06) * share, tilt: -0.12 * share };
}

/** A grid of plastic in the color of whoever holds it. */
function buildHead(head: Thing, color: string): void {
  const paint = cel(color);
  const size = reach * 0.96;
  // The ring already says where it is, and more would hide the insects.
  const add = (part: Part) => (part.castShadow = false);
  const edge = addPart(head, createRing(size, 0.07, 6, 30), paint);
  edge.rotation.x = Math.PI / 2;
  add(edge);
  for (const line of [-0.5, 0, 0.5]) {
    const long = 2 * size * Math.sqrt(1 - line * line);
    const along = createBlock(0.055, 0.05, long);
    add(addPart(head, along, paint, [line * size, 0, 0]));
    const across = createBlock(long, 0.05, 0.055);
    add(addPart(head, across, paint, [0, 0, line * size]));
  }
  const neck = createCylinder(0.07, 0.07, 0.4, 10);
  const part = addPart(head, neck, cel(palette.bone), [0, 0.02, -reach * 1.05]);
  part.rotation.x = Math.PI / 2;
}

/** Exactly as large as whatever gets hit. */
function buildRing(ring: Thing, color: string): void {
  for (const [thickness, height, paint] of [
    [0.075, 0, palette.ink],
    [0.05, 0.006, color],
  ] as const) {
    const shape = createRing(reach, thickness, 5, 40);
    const part = addDecal(ring, shape, flat(paint, { isPulledForward: true }));
    layDown(part).scale.z = 0.04;
    part.position.y = height;
  }
}

/** Five fat sausages on a ball, and none of them can hold anything. */
function buildBalloon(hand: Thing, skin: string): void {
  const paint = cel("#f0675a");
  addPart(hand, createBall(0.42, 20, 14), paint);
  for (const angle of [-0.75, -0.25, 0.25, 0.75]) {
    const finger = createBall(0.17, 12, 9);
    const part = addPart(hand, finger, paint, [
      Math.sin(angle) * 0.5,
      0.1,
      Math.cos(angle) * 0.5,
    ]);
    part.scale.set(0.85, 0.85, 1.3);
    part.rotation.y = angle;
  }
  const thumb = createBall(0.16, 12, 9);
  addPart(hand, thumb, paint, [0.42, 0.18, 0.02]).scale.y = 1.3;
  addDecal(hand, createBall(0.09, 8, 6), flat("#ffd9cf"), [-0.16, 0.3, 0.2]);
  // Where the sting went in.
  addPart(hand, createBall(0.07, 8, 6), cel(palette.darkRust), [0, 0.42, 0]);
  const cuff = createCylinder(0.2, 0.17, 0.16, 14);
  addPart(hand, cuff, cel(skin), [0, -0.12, -0.38]).rotation.x = Math.PI / 2;
}
