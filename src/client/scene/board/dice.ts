import { Euler, type Group, MathUtils, Quaternion, Vector3 } from "three";
import type { BoardEvent, BoardView } from "../../../shared/board.ts";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import { padHeight } from "../district/pads.ts";
import type { Cue, Director } from "./director.ts";
import type { Gang } from "./gang.ts";
import { buildDie, dieSize, restingDice } from "./props.ts";

const size = 0.72;
/** Above the ground, as long as nobody may know the number */
const hoverHeight = 0.55;
/** From there, everybody throws it up once more. */
const throwHeight = 2.3;
const growSeconds = 0.16;
/** From the air to the ground, with everything it still bounces */
const throwMs = 640;
const shrinkMs = 220;

type Roll = Extract<BoardEvent, { type: "ROLLED" }>;

interface Die {
  readonly object: Group;
  readonly ground: Vector3;
  /** How much of it is to be seen, from 0 to 1. */
  growth: number;
}

/**
 * One die for every figure. It spins in the air once somebody has picked, and
 * falls down with the number when everybody has.
 */
export class Dice {
  readonly #dice: readonly Die[];
  readonly #spin = new Euler();
  readonly #turn = new Quaternion();
  #seconds = 0;

  constructor(scene: Stage, count: number) {
    this.#dice = Array.from({ length: count }, () => {
      const object = scene.addProp(buildDie());
      object.visible = false;
      return { object, ground: new Vector3(), growth: 0 };
    });
  }

  advance(
    director: Director,
    board: BoardView,
    gang: Gang,
    seconds: number,
    isCalm: boolean,
  ): boolean {
    this.#seconds += seconds;
    let hasChanged = false;
    for (const [figure, die] of this.#dice.entries()) {
      const { object } = die;
      const wasVisible = object.visible;
      const roll = findRoll(director, figure);
      // A die that never stops spinning would not be calm.
      const isHovering = !roll && !isCalm && hasPicked(board, figure);
      object.visible = roll !== undefined || isHovering;
      if (!object.visible) {
        die.growth = 0;
        hasChanged ||= wasVisible;
        continue;
      }
      if (!wasVisible) this.#prepare(die, figure, director, gang);
      die.growth = isCalm ? 1 : Math.min(1, die.growth + seconds / growSeconds);
      if (roll) {
        const ageMs = isCalm ? throwMs : director.ageOf(roll);
        this.#fall(die, roll, ageMs, isCalm ? 0 : director.progressOf(roll));
      } else {
        this.#hover(die, figure);
      }
      hasChanged ||= !wasVisible || !isCalm;
    }
    return hasChanged;
  }

  #prepare(die: Die, figure: number, director: Director, gang: Gang): void {
    const pad = director.pads[figure] ?? 0;
    die.ground.copy(standingPlaceOn(pad));
    die.ground.y -= padHeight;
    die.ground.add(gang.findPlaceForDie(figure));
    die.ground.y += (dieSize / 2) * size;
  }

  #hover({ object, ground, growth }: Die, figure: number): void {
    const time = this.#seconds + figure * 0.7;
    object.position.copy(ground);
    object.position.y += hoverHeight + 0.12 * Math.sin(time * 3.1);
    object.quaternion.setFromEuler(
      this.#spin.set(time * 4.1, time * 2.3, time * 3.3),
    );
    object.scale.setScalar(size * growth);
  }

  #fall(die: Die, cue: Cue<Roll>, ageMs: number, progress: number): void {
    const { object, ground } = die;
    const share = Math.min(1, ageMs / throwMs);
    const rest = 1 - share;
    object.position.copy(ground);
    object.position.y +=
      Math.abs(Math.sin(share * Math.PI * 2.5)) * rest * throwHeight +
      rest * rest * hoverHeight;
    const resting = restingDice[cue.event.picked - 1];
    if (resting) object.quaternion.copy(resting);
    this.#spin.set(rest * 11, rest * 6, rest * 8);
    object.quaternion.premultiply(this.#turn.setFromEuler(this.#spin));
    const leftMs = (cue.endsAt - cue.startsAt) * (1 - progress);
    const shrinking = MathUtils.clamp(leftMs / shrinkMs, 0, 1);
    object.scale.setScalar(size * Math.min(die.growth, shrinking));
  }
}

function findRoll(director: Director, figure: number): Cue<Roll> | undefined {
  for (const cue of director.running) {
    if (isRollOf(cue, figure)) return cue;
  }
  return undefined;
}

function isRollOf(cue: Cue, figure: number): cue is Cue<Roll> {
  return cue.event.type === "ROLLED" && cue.event.figure === figure;
}

function hasPicked({ phase, figures }: BoardView, figure: number): boolean {
  return phase === "ROLL" && figures[figure]?.deciding === undefined;
}
