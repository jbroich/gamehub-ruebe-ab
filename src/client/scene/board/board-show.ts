import { MathUtils, Vector3 } from "three";
import type {
  BoardEvent,
  BoardView,
  DecisionKind,
} from "../../../shared/board.ts";
import { district as pads, startPad } from "../../../shared/map.ts";
import { panOf } from "../../sound/speaker.ts";
import { groundBelow, type Show, type Stage } from "../district-scene.ts";
import type { Cover } from "../view.ts";
import { readMood } from "./audience.ts";
import { Cash } from "./cash.ts";
import { type CloseUp, findCloseUp } from "./close-up.ts";
import { Dice } from "./dice.ts";
import { type Cue, Director } from "./director.ts";
import { Flags } from "./flags.ts";
import { Gang } from "./gang.ts";
import { Loot } from "./loot.ts";
import { findLooks, type Look } from "./looks.ts";
import { findMarks, findPadsInQuestion, type Mark } from "./marks.ts";
import { Pot } from "./pot.ts";
import { buildHole } from "./props.ts";
import { Rings } from "./rings.ts";
import { chooseShot, type Shot } from "./shot.ts";
import { Trap } from "./trap.ts";

/**
 * Further than what fits into the picture, gliding there would only blur. So the
 * camera flies there in an arc, see `View.flyTo`.
 */
const longestGlide = 16;

/** Close up, everything passes by much faster. */
const farthestCloseGlide = 5;

/** In meters. The figure itself must not leave the picture. */
const mostSideways = 6;

/** In meters, how much of the ground a label in front of a pad covers */
const labelDepth = 1.9;
/** How far in front of whoever starts the barge is still to be seen */
const startForeground = 3.6;
/** At the start, the camera hardly goes aside, or the barge would be cut off. */
const startSideways = 2.2;
/** Options further away are only to be seen on the map. */
const farthestForeground = 4.5;

/** In meters, where an amount is to be read close up */
const besideFigure = 1.55;
const chestHeight = 1.7;

const nothing: readonly never[] = [];

/** Questions about pads that may lie anywhere */
const farKinds: ReadonlySet<DecisionKind> = new Set([
  "PADLOCK",
  "HAND_CART",
  "MOVING_VAN",
  "VAN_LOAD",
]);

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Plays the board in the district. Gets what the server says, and turns it into
 * figures that walk, dice, flags and a camera that looks at the right place.
 */
export class BoardShow implements Show {
  /** Is called whenever something may have moved, to place the labels. */
  onFrame: (() => void) | undefined;
  /** Is called for every frame of the show, for whatever sounds along. */
  onAdvance: ((director: Director) => void) | undefined;
  /** Counts what the server said. */
  revision = 0;

  readonly #scene: Stage;
  readonly #now: () => number;
  readonly #director: Director;
  readonly #looks: readonly Look[];
  readonly #gang: Gang;
  readonly #dice: Dice;
  readonly #flags: Flags;
  readonly #cash: Cash;
  readonly #rings: Rings;
  readonly #loot: Loot;
  readonly #pot: Pot;
  #board: BoardView;
  #marks: readonly Mark[] = [];
  /** What somebody has to decide about, no matter who it is. */
  #padsInQuestion: readonly number[] = nothing;
  #isMapOpen = false;
  #closeUp: CloseUp | undefined;
  /** Whether the camera still comes back from a close-up. */
  #isClose = false;
  #pointedAt: number | undefined;
  #shot: Shot | undefined;
  readonly #lastFocus = new Vector3();
  readonly #place = new Vector3();

  /**
   * @param characters The position in `gang`, by the number of the figure
   * @param now The clock in milliseconds, because frames may take long.
   */
  constructor(
    scene: Stage,
    board: BoardView,
    characters: readonly number[],
    now = () => performance.now(),
  ) {
    this.#scene = scene;
    this.#now = now;
    this.#board = board;
    this.#director = new Director(board, now());
    const hole = scene.addProp(buildHole());
    this.#looks = findLooks(characters);
    this.#dice = new Dice(scene, this.#looks);
    const trap = new Trap(scene.forklift, hole);
    this.#gang = new Gang(scene, this.#looks, trap, board.you);
    this.#flags = new Flags(scene, this.#looks, board.you);
    this.#cash = new Cash(scene);
    this.#rings = new Rings(scene);
    this.#loot = new Loot(scene, characters.length);
    this.#pot = new Pot(scene);
    this.#gang.jumpTo(this.#director.pads);
    this.#take(board);
    scene.show = this;
  }

  /** Leaves the stage. Everybody stays where they are. */
  close(): void {
    if (this.#scene.show !== this) return;
    this.#scene.show = undefined;
    this.#scene.crowd.mood = {};
  }

  /** @param events What happened since the last time. */
  receive(board: BoardView, events: readonly BoardEvent[]): void {
    this.revision++;
    this.#director.receive(board, events, this.#now());
    this.#take(board);
  }

  #take(board: BoardView): void {
    this.#board = board;
    this.#marks = board.decision ? findMarks(board.decision, board) : [];
    this.#padsInQuestion =
      this.#marks.length > 0
        ? [...new Set(this.#marks.map(({ pad }) => pad))]
        : findPadsInQuestion(board);
    if (!board.decision) this.#pointedAt = undefined;
    if (board.phase === "AWARDS") this.#gang.lineUp();
    if (board.phase !== "FINISHED") return;
    this.#gang.lineUp(board.figures.map(({ placement }) => placement ?? 1));
  }

  /** Whether nothing happens at the moment. */
  get isAtRest(): boolean {
    return this.#director.isAtRest;
  }

  /** How long the audience should still watch, in milliseconds. */
  get timeLeft(): number {
    return this.#director.timeUntilFree(this.#now());
  }

  get running(): readonly Cue[] {
    return this.#director.running;
  }

  /** How much of the cue is over, from 0 to 1. */
  progressOf(cue: Cue): number {
    return this.#director.progressOf(cue);
  }

  /** How many steps the audience still expects from this figure. */
  stepsLeftOf(figure: number): number {
    const { turn } = this.#director;
    return turn?.figure === figure ? turn.stepsLeft : 0;
  }

  /** From 0, close to the figures, to 1, the whole map. */
  get overview(): number {
    return this.#scene.view.overview;
  }

  /** Shows the whole map until it is closed again. */
  openMap(isOpen: boolean): void {
    this.#isMapOpen = isOpen;
  }

  /** Looks at a figure before it is chosen. */
  pointAt(figure: number | undefined): void {
    this.#pointedAt = figure;
  }

  /** Looks around, given in angles. */
  turnBy(sideways: number, upwards: number): void {
    this.#scene.view.turnBy(sideways, upwards);
  }

  /** See `View.keepClear`. */
  keepClear(cover: Cover): void {
    this.#scene.view.keepClear(cover);
  }

  /** Where a figure ends in the picture, or `distance` meters above that. */
  projectHead(figure: number, distance = 0): ScreenPoint | undefined {
    const position = this.#gang.positionOf(figure);
    if (!position) return undefined;
    this.#place.copy(position);
    this.#place.y += (this.#looks[figure]?.height ?? 0) + distance;
    return this.#scene.view.project(this.#place);
  }

  /** Next to a figure, but only as long as it is seen close up. */
  projectSide(figure: number): ScreenPoint | undefined {
    const position = this.#gang.positionOf(figure);
    if (this.#closeUp?.figure !== figure || !position) return undefined;
    const { x, y, z } = position;
    return this.project(x + besideFigure, y + chestHeight, z);
  }

  /** What the picture is about, if it is right in front of somebody. */
  get closeUp(): CloseUp | undefined {
    return this.#closeUp;
  }

  /** See `Director.ageOf`. */
  ageOf(cue: Cue): number {
    return this.#director.ageOf(cue);
  }

  /** How far left or right a figure is to be seen, from -1 to 1. */
  findPan(figure: number): number {
    const x = this.projectHead(figure)?.x ?? 0.5;
    return panOf(x - 0.5, 0.5);
  }

  project(x: number, y: number, z: number): ScreenPoint | undefined {
    return this.#scene.view.project(this.#place.set(x, y, z));
  }

  /**
   * On which pads the figures really stand in the scene, no matter what anybody
   * believes. Undefined as long as something still happens.
   */
  findStandings(): (number | undefined)[] | undefined {
    const { phase } = this.#board;
    // In the end, everybody comes together somewhere else.
    const isOver = phase === "AWARDS" || phase === "FINISHED";
    if (!this.isAtRest || isOver) return undefined;
    return this.#board.figures.map((_, figure) =>
      this.#gang.findPadBelow(figure),
    );
  }

  advance(seconds: number, isCalm: boolean): boolean {
    const director = this.#director;
    const gang = this.#gang;
    director.advance(this.#now());
    this.onAdvance?.(director);
    this.#closeUp = this.#findCloseUp();
    // All of them have to move, so nothing here may stop at the first change.
    const changes = [
      gang.advance(director, seconds, isCalm),
      this.#dice.advance(director, gang, seconds, isCalm),
      this.#flags.advance(director, seconds, isCalm, this.#shot === "MAP"),
      this.#cash.advance(director, gang, isCalm),
      this.#loot.advance(director, gang, seconds, isCalm),
      this.#pot.advance(director, gang, seconds, isCalm),
      this.#rings.show(this.#findShiningPads()),
      this.#rings.advance(seconds, isCalm),
    ];
    this.#scene.crowd.mood = readMood(
      director,
      this.#board.phase === "FINISHED",
      (figure) => gang.positionOf(figure),
    );
    const { turn } = director;
    const own = gang.figureOf(this.#board.you);
    this.#scene.putRims?.({
      ...(turn && { turn: gang.figureOf(turn.figure) }),
      ...(own && { own }),
    });
    if (this.#closeUp) this.#comeClose(this.#closeUp.figure);
    else this.#aim(isCalm);
    return changes.includes(true);
  }

  /** Whoever looks for something on the map or has to decide is not disturbed. */
  #findCloseUp(): CloseUp | undefined {
    if (this.#isMapOpen || this.#board.decision) return undefined;
    const { phase } = this.#board;
    // In the end, everybody stands in a line.
    if (phase === "AWARDS" || phase === "FINISHED") return undefined;
    return findCloseUp(this.#director);
  }

  /** Glides to somebody nearby, but cuts to everybody else, as in a film. */
  #comeClose(figure: number): void {
    const { view } = this.#scene;
    const position = this.#gang.positionOf(figure);
    if (!position) return;
    if (position.distanceTo(this.#lastFocus) > farthestCloseGlide) view.cut();
    this.#lastFocus.copy(position);
    this.#isClose = true;
    view.showCloseUp(position, this.#looks[figure]?.height ?? 0);
  }

  /**
   * What somebody has to decide about, a first turf, where an item works, or
   * who is about to fight.
   */
  #findShiningPads(): readonly number[] {
    if (this.#padsInQuestion.length > 0) return this.#padsInQuestion;
    const item = this.running.findLast(
      ({ event }) =>
        event.type === "TURF_DEALT" ||
        event.type === "TURF_LOCKED" ||
        event.type === "TURFS_TRADED" ||
        event.type === "SOAP_LAID" ||
        event.type === "CART_RIDDEN",
    );
    if (item?.event.type === "TURF_DEALT") return [item.event.pad];
    if (item?.event.type === "TURF_LOCKED") return [item.event.pad];
    if (item?.event.type === "SOAP_LAID") return [item.event.pad];
    if (item?.event.type === "TURFS_TRADED") {
      return [item.event.taken, item.event.given];
    }
    if (item?.event.type === "CART_RIDDEN") return [item.event.to];
    const duel = this.running.find(
      ({ event }) => event.type === "DUEL_STARTED",
    );
    if (duel?.event.type !== "DUEL_STARTED") return nothing;
    const { challenger, opponent } = duel.event;
    const { pads } = this.#director;
    return [...new Set([pads[challenger] ?? 0, pads[opponent] ?? 0])];
  }

  followCamera(): void {
    this.onFrame?.();
  }

  #aim(isCalm: boolean): void {
    const { view } = this.#scene;
    const { you, decision, round, phase } = this.#board;
    const turn = this.#director.turn?.figure;
    // The pads to choose from may be far apart.
    const isAboutFarPads =
      decision !== undefined && farKinds.has(decision.kind);
    const shot = chooseShot({
      you,
      turn,
      isMapOpen: this.#isMapOpen || isAboutFarPads,
      isOpening: round === 1 && phase === "ROLL" && turn === undefined,
      isDeciding: decision !== undefined,
      pointedAt: this.#pointedAt,
      shownPad: typeof this.#shot === "object" ? this.#shot.pad : undefined,
      running: this.#director.running,
      clock: this.#director,
    });
    const isOther = shot !== this.#shot;
    const before = this.#shot;
    this.#shot = shot;
    if (shot === "MAP") {
      if (isOther) view.showOverview();
      return;
    }
    if (before === "MAP") view.turn(0, 0);
    const focus =
      typeof shot === "number"
        ? this.#gang.focusOf(this.#director, shot).clone()
        : groundBelow(shot.pad);
    if (this.#isAtStart(shot)) focus.x = pads[startPad]?.x ?? focus.x;
    if (this.#pointedAt === undefined) focus.x += this.#findSideways(focus);
    const isFarAway = focus.distanceTo(this.#lastFocus) > longestGlide;
    const wasClose = this.#isClose;
    this.#isClose = false;
    if (wasClose) {
      const distance = focus.distanceTo(this.#lastFocus);
      if (distance > farthestCloseGlide) view.cut();
    } else if (isFarAway && before !== undefined && before !== "MAP") {
      // Whoever wants less motion is there at once, and so is a brisk board. But
      // everybody has to see where the first turfs are.
      const isInHurry =
        this.#board.tempo === "BRISK" && typeof shot === "number";
      if (isCalm || isInHurry) view.cut();
      else view.flyTo(focus);
    }
    this.#lastFocus.copy(focus);
    view.focusOn(focus, this.#findForeground(focus));
  }

  /**
   * How far the camera goes aside, so that all options are to be seen next to
   * the figure and none of them lies behind the panel on the right.
   */
  #findSideways({ x }: Vector3): number {
    const distances = this.#marks
      .filter(({ figure }) => figure === undefined)
      .map(({ pad }) => (pads[pad]?.x ?? x) - x);
    const left = Math.min(0, ...distances);
    const right = Math.max(0, ...distances);
    // Close to the figure, everything is in front of the panel anyway.
    const panel = Math.max(0, right - 2) * 0.4;
    const most = this.#isAtStart(this.#shot) ? startSideways : mostSideways;
    return MathUtils.clamp((left + right) / 2 + panel, -most, most);
  }

  /** Whether the camera looks at somebody who is still on the barge. */
  #isAtStart(shot: Shot | undefined): boolean {
    return typeof shot === "number" && this.#director.pads[shot] === startPad;
  }

  /** The nearest option may be closer to the camera than the figure. */
  #findForeground({ z }: Vector3): number {
    let foreground = this.#isAtStart(this.#shot) ? startForeground : 0;
    for (const { pad, figure } of this.#marks) {
      // Others may be anywhere. Whoever wants to see them points at them.
      if (figure !== undefined) continue;
      const distance = (pads[pad]?.z ?? z) - z + labelDepth;
      if (distance < farthestForeground) {
        foreground = Math.max(foreground, distance);
      }
    }
    return foreground;
  }
}
