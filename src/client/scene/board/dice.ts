import { Euler, type Group, MathUtils, Quaternion, Vector3 } from "three";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import { padHeight } from "../district/pads.ts";
import type { Director, ShownTurn } from "./director.ts";
import type { Gang } from "./gang.ts";
import { buildDie, dieSize, restingDice } from "./props.ts";
import { secondThrowMs, throwBounces, throwMs } from "./timing.ts";

const { clamp, smoothstep } = MathUtils;

const size = 0.72;
/** Above the ground, as long as nobody knows the numbers */
const hoverHeight = 0.55;
/** From there, they are thrown up once more. */
const throwHeight = 2.3;
const growSeconds = 0.16;
/** How high the die jumps that is kicked along, and the other one that is not */
const kickHeight = 0.62;
const rejectionHeight = 1.5;
const rejectionDistance = 2.4;

interface Die {
  readonly object: Group;
  /** Where its middle is when it lies there. */
  readonly ground: Vector3;
  /** Where that was before the figure kicked it. */
  readonly kickedFrom: Vector3;
  /** How much of it is to be seen, from 0 to 1. */
  growth: number;
}

/**
 * The two or three dice of whoever has the turn. Both spin in the air and fall down in
 * front of the figure. It kicks the chosen one along from pad to pad, and with
 * every pad, the die rolls over to the next lower number.
 */
export class Dice {
  readonly #dice: readonly Die[];
  readonly #spin = new Euler();
  readonly #turn = new Quaternion();
  readonly #rolledOver = new Quaternion();
  /** What the dice showed in the last frame, and on which pad they were. */
  #shown: ShownTurn | undefined;
  #pad: number | undefined;
  #seconds = 0;

  constructor(scene: Stage) {
    this.#dice = [0, 1, 2].map(() => {
      const object = scene.addProp(buildDie());
      object.visible = false;
      return {
        object,
        ground: new Vector3(),
        kickedFrom: new Vector3(),
        growth: 0,
      };
    });
  }

  /** @returns whether anything looks different than before. */
  advance(
    director: Director,
    gang: Gang,
    seconds: number,
    isCalm: boolean,
  ): boolean {
    this.#seconds += seconds;
    const { turn } = director;
    const pad = turn && director.pads[turn.figure];
    const isKicked = pad !== this.#pad;
    let hasChanged = turn !== this.#shown;
    this.#pad = pad;
    this.#shown = turn;
    const places = turn && gang.findPlacesForDice(turn.figure);
    for (const [index, die] of this.#dice.entries()) {
      const { object } = die;
      const wasVisible = object.visible;
      const place = places?.[index];
      if (isKicked) die.kickedFrom.copy(die.ground);
      if (place && pad !== undefined) {
        die.ground.copy(standingPlaceOn(pad)).add(place);
        die.ground.y += (dieSize / 2) * size - padHeight;
      }
      const growth = isCalm ? 1 : seconds / growSeconds;
      die.growth = Math.min(1, (wasVisible ? die.growth : 0) + growth);
      object.visible =
        turn !== undefined && this.#show(die, index, turn, director, isCalm);
      hasChanged ||= object.visible ? !isCalm : wasVisible;
    }
    return hasChanged;
  }

  /** @returns whether the die is to be seen at all. */
  #show(
    die: Die,
    index: number,
    { dice, isWithoutDice, picked, stepsLeft }: ShownTurn,
    director: Director,
    isCalm: boolean,
  ): boolean {
    // Only whoever bought it has a third die.
    if (isWithoutDice || index >= (dice?.length ?? 2)) return false;
    if (!dice) {
      // A die that never stops spinning would not be calm.
      if (!isCalm) this.#hover(die, index);
      return !isCalm;
    }
    const findCue = (type: "ROLLED" | "PICKED" | "STEPPED") =>
      isCalm
        ? undefined
        : director.running.findLast(({ event }) => event.type === type);
    const number = dice[index] ?? 1;
    if (picked === undefined) {
      const roll = findCue("ROLLED");
      const ageMs = roll
        ? director.ageOf(roll) - index * secondThrowMs
        : Infinity;
      this.#fall(die, number, clamp(ageMs / throwMs, 0, 1));
      return true;
    }
    const pick = findCue("PICKED");
    const picking = pick ? director.progressOf(pick) : 1;
    if (index !== dice.indexOf(picked)) {
      this.#reject(die, number, picking, index === 0 ? -1 : 1);
      return picking < 1;
    }
    const step = findCue("STEPPED");
    if (step) {
      this.#kick(die, stepsLeft, director.progressOf(step));
      return true;
    }
    this.#lie(die, stepsLeft);
    die.object.position.y += Math.sin(picking * Math.PI) * kickHeight;
    return stepsLeft > 0;
  }

  /** @param number On top of the die, from 1 to 6 */
  #lie({ object, ground, growth }: Die, number: number): void {
    const resting = restingDice[clamp(number, 1, 6) - 1];
    if (resting) object.quaternion.copy(resting);
    object.position.copy(ground);
    object.scale.setScalar(size * growth);
  }

  #hover(die: Die, index: number): void {
    const { object, ground, growth } = die;
    const time = this.#seconds + index * 0.7;
    object.position.copy(ground);
    object.position.y += hoverHeight + 0.12 * Math.sin(time * 3.1);
    object.quaternion.setFromEuler(
      this.#spin.set(time * 4.1, time * 2.3, time * 3.3),
    );
    object.scale.setScalar(size * growth);
  }

  #fall(die: Die, number: number, progress: number): void {
    this.#lie(die, number);
    if (progress >= 1) return;
    const { object } = die;
    const rest = 1 - progress;
    object.position.y +=
      Math.abs(Math.sin(progress * Math.PI * throwBounces)) *
        rest *
        throwHeight +
      rest * rest * hoverHeight;
    this.#spin.set(rest * 11, rest * 6, rest * 8);
    object.quaternion.premultiply(this.#turn.setFromEuler(this.#spin));
  }

  /** Nobody needs this one, so it flies away to the side. */
  #reject(die: Die, number: number, progress: number, side: -1 | 1): void {
    this.#lie(die, number);
    const { object } = die;
    object.position.x += side * rejectionDistance * progress;
    object.position.y += Math.sin(progress * Math.PI) * rejectionHeight;
    this.#spin.set(0, 0, -side * progress * 7);
    object.quaternion.premultiply(this.#turn.setFromEuler(this.#spin));
    object.scale.multiplyScalar(1 - smoothstep(progress, 0.5, 1));
  }

  /** It tumbles on to the next pad, and is gone with the last one. */
  #kick(die: Die, stepsLeft: number, progress: number): void {
    const { object, kickedFrom, ground } = die;
    const before = restingDice[clamp(stepsLeft + 1, 1, 6) - 1];
    this.#lie(die, stepsLeft);
    object.position.lerpVectors(kickedFrom, ground, smoothstep(progress, 0, 1));
    object.position.y += Math.sin(progress * Math.PI) * kickHeight;
    // The new number is on top a little before the figure is there.
    const share = smoothstep(progress, 0, 0.85);
    const after = this.#rolledOver.copy(object.quaternion);
    if (before) object.quaternion.slerpQuaternions(before, after, share);
    this.#spin.set(0, 0, (1 - share) * share * 4);
    object.quaternion.premultiply(this.#turn.setFromEuler(this.#spin));
    if (stepsLeft === 0) object.scale.multiplyScalar(1 - share);
  }
}
