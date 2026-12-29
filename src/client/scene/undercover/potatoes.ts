import { type Bone, MathUtils } from "three";
import type { Pawn } from "../../../shared/movement.ts";
import {
  buildArm,
  buildBody,
  shoulderOf,
  type Wear,
} from "../district/vegetables.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";

const { clamp, damp, lerp } = MathUtils;

/** About as wide as their bodies in the rules. */
const size = 1.42;
/** Several of each, so that a hat alone never tells who somebody is. */
const clothes: readonly (readonly Wear[])[] = [
  ["CAP"],
  ["BEANIE"],
  [],
  ["STRAW_HAT"],
  ["APRON"],
  ["HEADSCARF"],
];
/** Steps per meter. */
const stride = 3.3;
const turnRate = 13;
const walkFrom = 0.5;

/** What somebody in the crowd is up to besides walking. */
export interface Doing {
  /** Not to be seen, because the player stands there instead. */
  readonly isGone?: boolean;
  /** For how many steps they have been angry, and where at. */
  readonly rage?: { readonly age: number; readonly heading: number };
  /** Everybody plays innocent. */
  readonly isWatched?: boolean;
}

interface Potato {
  readonly body: Bone;
  readonly arms: readonly [left: Bone, right: Bone];
  /** Nobody moves in step with the others. */
  readonly rhythm: number;
  heading: number | undefined;
  /** In radians, one round for two steps. */
  gait: number;
  /** From 0, standing, to 1, walking. */
  haste: number;
}

/**
 * The crowd. Whatever they do follows from where their bodies are, which every
 * page knows, and the picture is the same on all of them. Nothing in here ever
 * learns that somebody is a player.
 */
export class Potatoes {
  readonly #potatoes: readonly Potato[];
  #time = 0;

  constructor(pieces: Pieces, count: number) {
    const [x, y] = shoulderOf("POTATO");
    this.#potatoes = Array.from({ length: count }, (_, index) => {
      const wears = clothes[index % clothes.length] ?? [];
      const [body, left, right] = pieces.addLinked([
        (part) => buildBody(part, "POTATO", wears),
        (part) => buildArm(part, "POTATO"),
        (part) => buildArm(part, "POTATO"),
      ]) as [Bone, Bone, Bone];
      left.position.set(-x, y, 0.02);
      right.position.set(x, y, 0.02);
      body.add(left, right);
      body.rotation.order = "YXZ";
      hidePiece(body);
      return {
        body,
        arms: [left, right],
        rhythm: (index * 2.399) % 6.28,
        heading: undefined,
        gait: index * 1.7,
        haste: 0,
      };
    });
  }

  /** @param pawns Of the crowd. Without any, nobody is there yet. */
  show(
    pawns: readonly Pawn[],
    seconds: number,
    doingOf: (body: number) => Doing,
  ): void {
    this.#time += seconds;
    this.#potatoes.forEach((potato, index) => {
      const pawn = pawns[index];
      const doing = doingOf(index);
      if (!pawn || doing.isGone) return hidePiece(potato.body);
      this.#pose(potato, pawn, doing, seconds);
    });
  }

  #pose(potato: Potato, pawn: Pawn, doing: Doing, seconds: number): void {
    const { body, arms, rhythm } = potato;
    const [left, right] = arms;
    const { rage, isWatched } = doing;
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    const goal = rage?.heading ?? Math.atan2(pawn.facingX, pawn.facingZ);
    potato.heading = turnTo(potato.heading ?? goal, goal, seconds);
    const isWalking = speed > walkFrom;
    potato.haste = damp(potato.haste, isWalking ? 1 : 0, 14, seconds);
    potato.gait += speed * stride * seconds;
    const { haste, gait } = potato;
    const breath = Math.sin(this.#time * 2.3 + rhythm);

    body.position.set(pawn.x, 0.07 * haste * Math.abs(Math.sin(gait)), pawn.z);
    body.rotation.set(
      0.06 * haste,
      potato.heading,
      0.13 * haste * Math.sin(gait) + 0.02 * breath,
    );
    body.scale.set(size, size * (1 + 0.018 * breath), size);
    const swing = 0.75 * haste * Math.sin(gait);
    left.rotation.set(swing, 0, -0.32);
    right.rotation.set(-swing, 0, 0.32);
    if (rage) return this.#rage(potato, rage.age);
    if (!isWatched || isWalking) return;
    // Hands behind the back, and a look as if nothing had ever happened.
    const calm = 1 - haste;
    left.rotation.x = lerp(left.rotation.x, 0.75, calm);
    right.rotation.x = lerp(right.rotation.x, 0.75, calm);
    left.rotation.z = lerp(-0.32, 0.1, calm);
    right.rotation.z = lerp(0.32, -0.1, calm);
    body.rotation.x = -0.12 * calm;
  }

  /** Jumps up and down, and slaps whoever has done that. */
  #rage({ body, arms: [left, right] }: Potato, age: number): void {
    const hop = Math.abs(Math.sin(age * 0.45));
    body.position.y = 0.3 * hop;
    const forward = clamp(Math.sin(age * 0.45), 0, 1);
    body.rotation.x = 0.28 * forward;
    left.rotation.set(-2.5 + 1.1 * forward, 0, -0.45);
    right.rotation.set(-2.6 + 1.9 * forward, 0, 0.35);
  }
}

function turnTo(from: number, to: number, seconds: number): number {
  const missing = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return to - missing * Math.exp(-turnRate * seconds);
}
