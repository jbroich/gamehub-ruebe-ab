import { Euler, type Group, MathUtils, Quaternion, Vector3 } from "three";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import { padHeight } from "../district/pads.ts";
import { createSmoke } from "../finale/effects.ts";
import type { Bursts } from "../finale/particles.ts";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { Pieces } from "../minigame/pieces.ts";
import type { Cue, Director, ShownTurn } from "./director.ts";
import type { Gang } from "./gang.ts";
import type { Look } from "./looks.ts";
import { buildDie, dieSize, restingDice, restingYaw } from "./props.ts";
import { type DiePlace, rejections } from "./rejections.ts";
import {
  createThrowAct,
  isDue,
  type ThrowAct,
  type ThrowMoment,
} from "./throw-acts.ts";
import {
  type Flight,
  flyAlong,
  riseMs,
  settleMsOf,
  shineMs,
  throwPlans,
  touchesOf,
} from "./throws.ts";

const { clamp, lerp, smoothstep } = MathUtils;

const size = 0.72;
/** How high a die jumps that is kicked along from pad to pad */
const kickHeight = 0.62;

/**
 * While somebody chooses, the dice float in front of the feet and turn their
 * number to the camera. On the ground, it would be seen from the side.
 */
const offer = {
  size: 0.94,
  height: 0.46,
  /** They need more room, compared to where they fell. */
  spread: 1.25,
  bobbing: 0.05,
} as const;
/** Tilts the number forward, with a bit of one side left to see. */
const offerTurn = new Quaternion()
  .setFromEuler(new Euler(0, 0.24, 0))
  .multiply(new Quaternion().setFromEuler(new Euler(0.98, 0, 0)))
  .multiply(new Quaternion().setFromEuler(new Euler(0, -restingYaw, 0)));

/** From here on it balances on an edge, or its number would look at the sky. */
const edgeHeight = 0.13;
/** The chosen one flies to the feet. */
const pickMs = 340;
const pickHeight = 1.1;
const rejectMs = 700;

/**
 * How much of the depth belongs to dice in front. Everything else on the board
 * is further away than that, because nothing is closer than a meter.
 */
const frontDepth = 0.4;

class Die {
  readonly object: Group;
  /** The same die, but shining. Belongs to `object`. */
  readonly #shine: Group;
  readonly #body: readonly { visible: boolean }[];
  /** Where its middle is when it lies there. */
  readonly ground = new Vector3();
  /** Where that was before the figure kicked it. */
  readonly kickedFrom = new Vector3();
  /** Where it left the figure. */
  readonly thrownFrom = new Vector3();
  /** How it was to be seen when somebody chose, and where it lay by then. */
  readonly chosenFrom: DiePlace = {
    position: new Vector3(),
    quaternion: new Quaternion(),
    scale: new Vector3(),
  };
  readonly chosenGround = new Vector3();
  readonly lying = new Quaternion();
  hasLeft = false;
  /** Whether nothing on the board may cover it. */
  isInFront = false;

  constructor(object: Group, shine: Group) {
    this.object = object;
    object.traverse((part) => {
      // Its own parts still cover each other, and the shadow stays where it is.
      part.onBeforeRender = (renderer) => {
        if (this.isInFront) renderer.getContext().depthRange(0, frontDepth);
      };
      part.onAfterRender = (renderer) => {
        if (this.isInFront) renderer.getContext().depthRange(0, 1);
      };
    });
    this.#shine = shine;
    this.#body = object.children.filter((child) => child !== shine);
    this.shine(false);
    object.visible = false;
  }

  shine(isShining: boolean): void {
    this.#shine.visible = isShining;
    for (const part of this.#body) part.visible = !isShining;
  }

  /** Turns the number to the camera, wherever the figure goes. */
  balance(number: number): void {
    this.lie(number);
    this.object.position.y += edgeHeight;
    this.object.quaternion.premultiply(offerTurn);
  }

  /** @param number On top of the die, from 1 to 6 */
  lie(number: number): void {
    const { object } = this;
    const resting = restingDice[clamp(number, 1, 6) - 1];
    if (resting) this.lying.copy(resting);
    object.quaternion.copy(this.lying);
    object.position.copy(this.ground);
    object.scale.setScalar(size);
  }
}

/** What belongs to the throw of one figure. */
interface Prepared {
  readonly act: ThrowAct;
  readonly dust: Bursts;
  readonly pieces: Pieces;
}

const spin = new Euler();
const rotation = new Quaternion();
const kickedOver = new Quaternion();
const rolledOver = new Quaternion();
const axis = new Vector3();

/**
 * The dice of whoever has the turn. Everybody throws them in their own way, see
 * `throws.ts`. They lie there, shine, and rise for whoever has to choose. The
 * figure kicks the chosen one along from pad to pad, and with every pad, it
 * rolls over to the next lower number. Nobody ever sees the others again.
 */
export class Dice {
  readonly #scene: Stage;
  readonly #names: readonly FigureName[];
  readonly #prepared: ReadonlyMap<FigureName, Prepared>;
  readonly #dice: Die[] = [];
  readonly #flight: Flight = {
    along: 0,
    down: 0,
    height: 0,
    turn: 0,
    growth: 0,
  };
  /** What the dice showed in the last frame, and on which pad they were. */
  #shown: ShownTurn | undefined;
  #pad: number | undefined;
  #seconds = 0;
  /** The throw and the choice of the last frame, and how old they were. */
  #roll: Cue | undefined;
  #rollAge = 0;
  #pick: Cue | undefined;
  #pickAge = 0;
  #staged: Prepared | undefined;

  constructor(scene: Stage, looks: readonly Look[]) {
    this.#scene = scene;
    this.#names = looks.map(({ name }) => name);
    const object = scene.addProp(buildDie());
    const shine = scene.addProp(buildDie(true));
    object.add(shine);
    this.#dice.push(new Die(object, shine));
    this.#prepared = new Map(
      [...new Set(this.#names)].map((name) => {
        const pieces = new Pieces();
        const act = createThrowAct(name, pieces);
        const dust = createSmoke(pieces, { count: 9, seed: 31, scale: 0.8 });
        dust.hide();
        scene.addPieces(pieces);
        pieces.object.visible = false;
        return [name, { act, dust, pieces }];
      }),
    );
    // Almost every throw needs two of them, so nobody waits for that later.
    this.#dieAt(1);
  }

  #dieAt(index: number): Die {
    const known = this.#dice[index];
    if (known) return known;
    const [pattern] = this.#dice;
    if (!pattern) throw new Error("There is no die to copy");
    const object = this.#scene.addCopy(pattern.object);
    const shine = object.children.at(-1) as Group;
    const die = new Die(object, shine);
    this.#dice.push(die);
    return die;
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
    const hasChanged = turn !== this.#shown;
    this.#pad = pad;
    this.#shown = turn;

    const count = turn?.dice?.length ?? 0;
    const places = turn && gang.findPlacesForDice(turn.figure, count);
    if (count > 0) this.#dieAt(count - 1);
    const wasVisible = this.#dice.map(({ object }) => object.visible);
    for (const [index, die] of this.#dice.entries()) {
      if (isKicked) die.kickedFrom.copy(die.ground);
      const place = places?.[index];
      if (place && pad !== undefined) {
        die.ground.copy(standingPlaceOn(pad)).add(place);
        die.ground.y += (dieSize / 2) * size - padHeight;
      }
    }
    this.#stage(director, isCalm);
    const isMoving = turn?.dice
      ? this.#play(director, gang, turn, turn.dice, isCalm)
      : this.#clear();
    this.#advanceEffects(director, gang, seconds);
    return (
      hasChanged ||
      isMoving ||
      (!isCalm && this.#staged !== undefined) ||
      this.#dice.some(
        ({ object }, index) => object.visible !== wasVisible[index],
      )
    );
  }

  /** @returns whether anything may have moved. */
  #clear(): boolean {
    for (const { object } of this.#dice) object.visible = false;
    this.#pick = undefined;
    return false;
  }

  #play(
    director: Director,
    gang: Gang,
    turn: ShownTurn,
    numbers: readonly number[],
    isCalm: boolean,
  ): boolean {
    const figure = gang.figureOf(turn.figure);
    const name = this.#names[turn.figure];
    if (!figure || !name) return this.#clear();
    for (const [index, { object }] of this.#dice.entries()) {
      if (index >= numbers.length) object.visible = false;
    }
    const thrown = this.#dice.slice(0, numbers.length);
    if (turn.picked === undefined) {
      const age = this.#roll ? director.ageOf(this.#roll) : Infinity;
      this.#throw(thrown, numbers, name, figure, age, isCalm);
      return !isCalm;
    }

    const chosen = Math.max(0, numbers.indexOf(turn.picked));
    const pick = isCalm ? undefined : findCue(director, "PICKED");
    if (pick && pick !== this.#pick) {
      this.#pickAge = 0;
      for (const { chosenFrom, chosenGround, object, ground } of thrown) {
        chosenFrom.position.copy(object.position);
        chosenFrom.quaternion.copy(object.quaternion);
        chosenFrom.scale.copy(object.scale);
        chosenGround.copy(ground);
      }
    }
    this.#pick = pick;
    const age = pick ? director.ageOf(pick) : Infinity;
    const step = isCalm ? undefined : findCue(director, "STEPPED");
    for (const [index, die] of thrown.entries()) {
      if (index !== chosen) {
        const side = index < chosen ? -1 : 1;
        this.#reject(die, name, figure, side, age);
        continue;
      }
      die.object.visible = turn.stepsLeft > 0 || step !== undefined;
      die.isInFront = true;
      die.shine(true);
      if (step) this.#kick(die, turn.stepsLeft, director.progressOf(step));
      else this.#land(die, turn.stepsLeft, clamp(age / pickMs, 0, 1));
    }
    this.#pickAge = age;
    return !isCalm;
  }

  /** From whoever throws them to the ground, and from there to the player. */
  #throw(
    thrown: readonly Die[],
    numbers: readonly number[],
    name: FigureName,
    figure: Figure,
    age: number,
    isCalm: boolean,
  ): void {
    const plan = throwPlans[name];
    // After a reload, nobody knows how they got there.
    const before = this.#roll ? this.#rollAge : Infinity;
    const moment = this.#momentOf(thrown, figure, age);
    const { view } = this.#scene;
    const [releaseShake, touchShake] = plan.shake;
    if (isDue(plan.releaseMs, before, age)) view.shake(releaseShake);
    const settled = settleMsOf(plan, numbers.length);
    const rise = smoothstep(age - settled - shineMs, 0, riseMs);
    const count = numbers.length;
    for (const [index, die] of thrown.entries()) {
      const { object, thrownFrom, ground } = die;
      const number = numbers[index] ?? 1;
      const [touch = 0, , rest = 0] = touchesOf(plan, index);
      if (isDue(touch, before, age)) {
        view.shake(touchShake);
        axis.copy(ground);
        axis.y -= (dieSize / 2) * size * 0.8;
        this.#staged?.dust.burst(axis, { count: 3, spread: 1.3, rise: 0.3 });
      }
      die.shine(age >= rest);
      // Until it has touched the ground, it may still come out of a sleeve.
      die.isInFront = age >= touch;
      if (rise > 0) {
        this.#offer(die, { index, count, number }, rise, isCalm);
        continue;
      }
      const hasLeft = age >= plan.releaseMs + index * plan.betweenMs;
      let held = plan.startSize;
      if (!die.hasLeft) {
        held = this.#staged?.act.hold(moment, index, thrownFrom) ?? 0;
        die.hasLeft = hasLeft;
      }
      const flight = flyAlong(this.#flight, plan, index, age);
      die.lie(number);
      object.visible = hasLeft || held > 0;
      if (age >= rest) continue;
      object.position.x = lerp(thrownFrom.x, ground.x, flight.along);
      object.position.z = lerp(thrownFrom.z, ground.z, flight.along);
      object.position.y =
        lerp(thrownFrom.y, ground.y, flight.down) + flight.height;
      const start = hasLeft ? plan.startSize : held;
      object.scale.setScalar(size * lerp(start, 1, flight.growth));
      // They roll to where they are going, each a little to its own side.
      axis.set(1, 0, 0.35 * (index % 2 ? -1 : 1) * (1 - flight.down));
      object.quaternion.premultiply(
        rotation.setFromAxisAngle(axis.normalize(), -flight.turn),
      );
    }
  }

  #momentOf(thrown: readonly Die[], figure: Figure, age: number): ThrowMoment {
    return {
      figure,
      seconds: age / 1000,
      before: this.#rollAge / 1000,
      grounds: thrown.map(({ ground }) => ground),
      dice: thrown.map(({ object }) => object.position),
    };
  }

  /** Turns the number to whoever has to choose. */
  #offer(
    die: Die,
    { index, count, number }: { index: number; count: number; number: number },
    share: number,
    isCalm: boolean,
  ): void {
    die.lie(number);
    die.shine(true);
    const { object, ground } = die;
    const aside = index - (count - 1) / 2;
    const bob = isCalm ? 0 : Math.sin(this.#seconds * 2.6 + index * 1.1);
    object.visible = true;
    object.position.x += aside * dieSize * (offer.spread - 1) * share;
    object.position.y = ground.y + (offer.height + offer.bobbing * bob) * share;
    object.quaternion.premultiply(rotation.identity().slerp(offerTurn, share));
    object.scale.setScalar(lerp(size, offer.size, share));
  }

  /** The chosen one goes to the feet, and shows how far it is from here. */
  #land(die: Die, number: number, share: number): void {
    die.balance(number);
    if (share >= 1) return;
    const { object, chosenFrom } = die;
    const eased = share ** 1.4;
    object.position.lerpVectors(chosenFrom.position, object.position, eased);
    object.position.y += 4 * share * (1 - share) * pickHeight;
    object.quaternion.slerpQuaternions(
      chosenFrom.quaternion,
      object.quaternion,
      eased,
    );
    // Once around itself, because it has been chosen
    spin.set(0, smoothstep(share, 0, 1) * 2 * Math.PI, 0);
    object.quaternion.premultiply(rotation.setFromEuler(spin));
    object.scale.setScalar(lerp(chosenFrom.scale.x, size, eased));
  }

  #reject(
    die: Die,
    name: FigureName,
    figure: Figure,
    side: -1 | 1,
    age: number,
  ): void {
    const { object, chosenFrom, chosenGround } = die;
    const share = age / rejectMs;
    object.visible = share < 1;
    if (share >= 1) return;
    die.shine(false);
    // It flies over shoulders and into bags.
    die.isInFront = false;
    object.position.copy(chosenFrom.position);
    object.quaternion.copy(chosenFrom.quaternion);
    object.scale.copy(chosenFrom.scale);
    rejections[name](object, {
      share,
      from: chosenFrom,
      ground: chosenGround,
      lying: die.lying,
      side,
      figure,
      camera: this.#scene.view.camera.position,
    });
    this.#staged?.act.reject?.(
      share,
      this.#pickAge / rejectMs,
      object.position,
    );
  }

  /** It tumbles on to the next pad, and is gone with the last one. */
  #kick(die: Die, stepsLeft: number, progress: number): void {
    const { object, kickedFrom, ground } = die;
    die.balance(stepsLeft + 1);
    kickedOver.copy(object.quaternion);
    die.balance(stepsLeft);
    object.position.lerpVectors(kickedFrom, ground, smoothstep(progress, 0, 1));
    object.position.y += edgeHeight + Math.sin(progress * Math.PI) * kickHeight;
    // The new number is on top a little before the figure is there.
    const share = smoothstep(progress, 0, 0.85);
    const after = rolledOver.copy(object.quaternion);
    object.quaternion.slerpQuaternions(kickedOver, after, share);
    spin.set(0, 0, (1 - share) * share * 4);
    object.quaternion.premultiply(rotation.setFromEuler(spin));
    if (stepsLeft === 0) object.scale.multiplyScalar(1 - share);
  }

  /** Brings what belongs to the latest throw, and takes it away again. */
  #stage(director: Director, isCalm: boolean): void {
    const cue = isCalm ? undefined : findCue(director, "ROLLED");
    if (cue === this.#roll) return;
    this.#roll = cue;
    this.#rollAge = 0;
    // What still flies may land, but nobody goes on spitting fire.
    if (!cue) return this.#staged?.act.hide();
    this.#unstage();
    const figure = cue.event.type === "ROLLED" ? cue.event.figure : 0;
    this.#staged = this.#prepared.get(this.#names[figure] ?? "KNARZ");
    if (this.#staged) this.#staged.pieces.object.visible = true;
    for (const die of this.#dice) die.hasLeft = false;
  }

  #unstage(): void {
    if (!this.#staged) return;
    const { act, dust, pieces } = this.#staged;
    act.hide();
    dust.hide();
    pieces.object.visible = false;
    this.#staged = undefined;
  }

  /** The dice may already be somewhere else, but the smoke is not. */
  #advanceEffects(director: Director, gang: Gang, seconds: number): void {
    if (!this.#staged) return;
    const { act, dust } = this.#staged;
    const roll = this.#roll;
    if (roll?.event.type === "ROLLED") {
      const { figure, dice } = roll.event;
      const thrower = gang.figureOf(figure);
      const thrown = this.#dice.slice(0, dice.length);
      const age = director.ageOf(roll);
      if (thrower) act.show(this.#momentOf(thrown, thrower, age));
      this.#rollAge = age;
    } else if (!findCue(director, "PICKED")) return this.#unstage();
    act.advance(seconds);
    dust.advance(seconds);
  }
}

function findCue(
  { running }: Director,
  type: "ROLLED" | "PICKED" | "STEPPED",
): Cue | undefined {
  return running.findLast(({ event }) => event.type === type);
}
