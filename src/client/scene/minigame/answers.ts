import { type Bone, type Camera, Quaternion, Vector3 } from "three";
import {
  type AnswerKind,
  answerLooks,
  arrowCorners,
  bounceArrow,
  findContact,
  poseAnswer,
} from "../../minigames/answer-looks.ts";
import type { Happening, ScenePlace } from "../../minigames/minigame.ts";
import type { Figure } from "../figures/figure.ts";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { createCutout, createSlab } from "../shapes/geometries.ts";
import { hidePiece, Pieces } from "./pieces.ts";
import type { Workshop } from "./minigame-scene.ts";

/** What the frame knows and the scene has to show. */
export interface SceneFeedback {
  /** Of this frame only. */
  readonly happenings: readonly Happening[];
  /** Where the own player should go, if somebody has to tell them. */
  readonly target: ScenePlace | undefined;
}

/** If six people do something at once, all six have to get an answer. */
const mostAtOnce = 7;
/** So far, an answer is in front of whoever it belongs to. */
const towardsCamera = 1.1;
/** Further away than this, everything grows, so that it stays as large. */
const usualDistance = 15;
/**
 * Closer than this, signs shrink. In a duel, they would cover the whole figure. A
 * star is not a sign: it belongs to the two who touch, and grows with them.
 */
const closeDistance = 12;
const ownSize = 1.25;
/** How strongly the picture shakes if something happens to the own figure. */
const shakes: Partial<Record<AnswerKind, number>> = { HIT: 0.1, LOSE: 0.05 };
/** Between the place itself and the tip of the arrow. */
const arrowHeight = 0.35;
const arrowSize = 0.72;

interface Answer {
  readonly joint: Bone;
  readonly place: Vector3;
  size: number;
  age: number;
}

/**
 * Stars, ticks and warnings that appear wherever something happens, and the
 * arrow that says where to go. All of them look into the camera.
 */
export class Answers {
  /** Belongs into the scene. */
  readonly object;
  readonly #workshop: Workshop;
  readonly #pools: ReadonlyMap<AnswerKind, readonly Answer[]>;
  readonly #next = new Map<AnswerKind, number>();
  readonly #arrow: Bone;
  /** Of the arrow, from 0, hidden, to 1. */
  #growth = 0;
  #seconds = 0;
  readonly #toCamera = new Vector3();
  readonly #turn = new Quaternion();

  /** @param color Of the own figure. */
  constructor(workshop: Workshop, color: string) {
    this.#workshop = workshop;
    const pieces = new Pieces();
    const kinds = Object.keys(answerLooks) as AnswerKind[];
    this.#pools = new Map(
      kinds.map((kind) => [
        kind,
        Array.from({ length: mostAtOnce }, () => {
          const joint = pieces.add((piece) => buildAnswer(piece, kind));
          hidePiece(joint);
          return { joint, place: new Vector3(), size: 1, age: Infinity };
        }),
      ]),
    );
    this.#arrow = pieces.add((arrow) => {
      const depth = 0.2;
      const part = addPart(arrow, createSlab(arrowCorners, depth), cel(color));
      part.position.z = -depth / 2;
      // A shadow on the ground would look like something to jump over.
      part.castShadow = false;
    });
    hidePiece(this.#arrow);
    pieces.bake(workshop.baker, workshop.materials);
    this.object = pieces.object;
  }

  /** Has to be called for every frame, once the camera is where it belongs. */
  advance(
    { happenings, target }: SceneFeedback,
    figures: readonly Figure[],
    seconds: number,
    isCalm: boolean,
  ): void {
    this.#seconds += seconds;
    for (const happening of happenings) {
      this.#start(happening, figures);
      const { kind, position } = happening;
      const strength = shakes[kind];
      if (strength && !isCalm && position === this.#workshop.own) {
        this.#workshop.camera.shake(strength);
      }
    }
    const { camera } = this.#workshop.camera;
    for (const [kind, answers] of this.#pools) {
      for (const answer of answers) this.#move(kind, answer, camera, seconds);
    }
    this.#point(target, camera, seconds, isCalm);
  }

  #start(happening: Happening, figures: readonly Figure[]): void {
    const { kind, position, by, at } = happening;
    const pool = this.#pools.get(kind) ?? [];
    const next = this.#next.get(kind) ?? 0;
    this.#next.set(kind, (next + 1) % mostAtOnce);
    const answer = pool[next];
    const figure = position === undefined ? undefined : figures[position];
    if (!answer || (!at && !figure)) return;
    if (at) answer.place.set(...at);
    else if (figure) {
      answer.place.copy(figure.position);
      const shover = by === undefined ? undefined : figures[by];
      if (shover) {
        const { x, z } = findContact(figure.position, shover.position);
        answer.place.set(x, answer.place.y, z);
      }
      answer.place.y += answerLooks[kind].height;
    }
    answer.size = position === this.#workshop.own ? ownSize : 1;
    answer.age = 0;
  }

  #move(
    kind: AnswerKind,
    answer: Answer,
    camera: Camera,
    seconds: number,
  ): void {
    if (answer.age === Infinity) return;
    const share = answer.age / answerLooks[kind].seconds;
    answer.age += seconds;
    if (share >= 1) {
      answer.age = Infinity;
      return hidePiece(answer.joint);
    }
    const { scale, rise, turn } = poseAnswer(kind, share);
    const { joint, place, size } = answer;
    const distance = this.#face(joint, place, camera, turn);
    const growth = findGrowth(kind, distance);
    joint.position.y += rise;
    joint.scale.setScalar(Math.max(0.001, scale * size * growth));
  }

  /**
   * Turns something towards the camera and puts it in front of whatever is
   * there. Returns how far away that is.
   */
  #face(joint: Bone, place: Vector3, camera: Camera, turn: number): number {
    const toCamera = this.#toCamera.copy(camera.position).sub(place);
    const distance = toCamera.length();
    joint.position
      .copy(place)
      .addScaledVector(toCamera.divideScalar(distance), towardsCamera);
    this.#turn.setFromAxisAngle(zAxis, turn);
    joint.quaternion.copy(camera.quaternion).multiply(this.#turn);
    return distance;
  }

  #point(
    target: ScenePlace | undefined,
    camera: Camera,
    seconds: number,
    isCalm: boolean,
  ): void {
    // It grows and shrinks, because something that blinks away looks broken.
    const goal = target ? 1 : 0;
    const step = seconds * 5;
    const missing = goal - this.#growth;
    this.#growth += Math.min(step, Math.max(-step, missing));
    if (this.#growth <= 0) return hidePiece(this.#arrow);
    const arrow = this.#arrow;
    if (target) arrow.position.set(...target);
    const distance = camera.position.distanceTo(arrow.position);
    const size = arrowSize * Math.max(1, distance / usualDistance);
    if (target) {
      const bounce = isCalm ? 0.2 : bounceArrow(this.#seconds);
      arrow.position.y += (arrowHeight + bounce) * size;
    }
    arrow.quaternion.copy(camera.quaternion);
    arrow.scale.setScalar(this.#growth * size);
  }
}

/** How large an answer has to be so that it looks alike in every game. */
export function findGrowth(kind: AnswerKind, distance: number): number {
  if (distance > usualDistance) return distance / usualDistance;
  return kind === "HIT" ? 1 : Math.min(1, distance / closeDistance);
}

const zAxis = new Vector3(0, 0, 1);

function buildAnswer(piece: Thing, kind: AnswerKind): void {
  answerLooks[kind].layers.forEach(({ corners, color }, layer) => {
    const shape = createCutout(corners);
    if (layer === 0) addPart(piece, shape, flat(color)).castShadow = false;
    else addDecal(piece, shape, flat(color), [0, 0, 0.012 * layer]);
  });
}
