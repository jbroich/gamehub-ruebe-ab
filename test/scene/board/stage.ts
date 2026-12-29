import { Group, type Object3D, Vector3 } from "three";
import { vi } from "vitest";
import { chooseForBot } from "../../../src/server/bot.ts";
import { Board } from "../../../src/server/board.ts";
import { restingDice } from "../../../src/client/scene/board/props.ts";
import type { Show, Stage } from "../../../src/client/scene/district-scene.ts";
import {
  figureDesigns,
  type FigureName,
} from "../../../src/client/scene/figures/cast.ts";
import { Figure } from "../../../src/client/scene/figures/figure.ts";
import { Baker } from "../../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../../src/client/scene/ink/ink-materials.ts";
import type { Pieces } from "../../../src/client/scene/minigame/pieces.ts";
import { View } from "../../../src/client/scene/view.ts";
import type { BoardEvent, BoardView } from "../../../src/shared/board.ts";
import { createRandom } from "../../../src/shared/random.ts";

/** Faces are painted on a canvas, and here is none. */
const paper = new Proxy({}, { get: () => () => undefined, set: () => true });
vi.stubGlobal("document", {
  createElement: () => ({ getContext: () => paper }),
});

/** Like the district, but without a graphics card and without any houses. */
export class TestStage implements Stage {
  readonly view = new View();
  readonly forklift = new Group();
  readonly crowd: Stage["crowd"] = { mood: {} };
  readonly figures: Figure[] = [];
  readonly props: Group[] = [];
  /** Of every throw, in the order of the figures. */
  readonly pieces: Group[] = [];
  rims: { turn?: Figure; own?: Figure } = {};
  show: Show | undefined;
  readonly #baker = new Baker();
  readonly #materials = new InkMaterials();

  constructor() {
    this.forklift.position.set(-5.7, 0, 1.15);
  }

  gather(names: readonly FigureName[]): Figure[] {
    this.figures.push(...names.map((name) => new Figure(figureDesigns[name])));
    return this.figures;
  }

  putRims(rims: { turn?: Figure; own?: Figure }): void {
    this.rims = rims;
  }

  addProp(built: Object3D): Group {
    const prop = this.#materials.createGroup(this.#baker.bake(built));
    this.props.push(prop);
    return prop;
  }

  addCopy(prop: Group): Group {
    const copy = prop.clone();
    this.props.push(copy);
    return copy;
  }

  addPieces(pieces: Pieces): void {
    pieces.bake(this.#baker, this.#materials);
    this.pieces.push(pieces.object);
  }

  /** One frame, as the district would do it. */
  advance(seconds: number, isCalm = false): boolean {
    const hasChanged = this.show?.advance(seconds, isCalm) ?? false;
    const hasMoved = this.view.advance(isCalm ? undefined : seconds);
    this.show?.followCamera();
    return hasChanged || hasMoved;
  }
}

/** Every die has a shining twin inside, and nothing else has. */
export function findDice({ props }: TestStage): Group[] {
  return props.filter(({ children }) =>
    children.some((child) => child instanceof Group),
  );
}

const upwards = new Vector3(0, 1, 0);

/** The number that looks at the camera, unless none of them really does. */
export function readDie({ view }: TestStage, die: Group): number | undefined {
  const { position, quaternion } = die;
  const camera = view.camera.position.clone().sub(position).normalize();
  const facing = restingDice.findIndex((resting) => {
    const side = upwards.clone().applyQuaternion(resting.clone().invert());
    return side.applyQuaternion(quaternion).dot(camera) > 0.9;
  });
  return facing < 0 ? undefined : facing + 1;
}

/** A board with everybody on the given pads. Nobody has the turn. */
export function createBoard(
  pads: readonly number[],
  changes: Partial<BoardView> = {},
): BoardView {
  return {
    you: 0,
    round: 1,
    rounds: 5,
    tempo: "BRISK",
    phase: "PAD",
    order: [...pads.keys()],
    figures: pads.map((pad) => ({ pad, cash: 10 })),
    turfs: [],
    ...changes,
  };
}

const tickMs = 20;
const thoughtMs = 900;
const contestMs = 5000;

/**
 * Plays a whole game with bots at the pace of the server.
 * @param onTick Is called every 20 ms, with what a page would get now.
 */
export function playMatch(
  figureCount: number,
  seed: number,
  onTick: (
    now: number,
    board: BoardView,
    events: readonly BoardEvent[] | undefined,
  ) => void,
): void {
  const random = createRandom(seed);
  const board = new Board({ figureCount, rounds: 5, random, now: 0 });
  let thinksUntil: number | undefined;
  let contestEndsAt: number | undefined;
  let last = "";
  for (let now = 0; !board.placements; now += tickMs) {
    board.advance(now);
    const thinker = board.viewFor(0).turn?.figure ?? 0;
    const decision = board.decisionOf(thinker);
    if (decision) thinksUntil ??= now + thoughtMs * (0.5 + random());
    if (decision && thinksUntil !== undefined && now >= thinksUntil) {
      thinksUntil = undefined;
      const choice = chooseForBot(board.viewFor(thinker), random);
      board.decide(thinker, decision.kind, choice);
    }
    const game = board.requestedGame;
    if (game) contestEndsAt ??= now + contestMs;
    if (game && contestEndsAt !== undefined && now >= contestEndsAt) {
      contestEndsAt = undefined;
      board.finishGame(game.figures.map((figure) => [figure]));
    }
    const view = board.viewFor(0);
    const events = board.takeEvents();
    const content = JSON.stringify({ ...view, decision: view.decision?.kind });
    const hasNews = events.length > 0 || content !== last;
    last = content;
    onTick(now, view, hasNews ? events : undefined);
  }
}
