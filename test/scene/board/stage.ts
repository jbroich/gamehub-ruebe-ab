import { Group, type Object3D } from "three";
import { chooseForBot } from "../../../src/server/bot.ts";
import { Board } from "../../../src/server/board.ts";
import type { Show, Stage } from "../../../src/client/scene/district-scene.ts";
import {
  figureDesigns,
  type FigureName,
} from "../../../src/client/scene/figures/cast.ts";
import { Figure } from "../../../src/client/scene/figures/figure.ts";
import { Baker } from "../../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../../src/client/scene/ink/ink-materials.ts";
import { View } from "../../../src/client/scene/view.ts";
import type { BoardEvent, BoardView } from "../../../src/shared/board.ts";
import { createRandom } from "../../../src/shared/random.ts";

/** Like the district, but without a graphics card and without any houses. */
export class TestStage implements Stage {
  readonly view = new View();
  readonly forklift = new Group();
  readonly figures: Figure[] = [];
  readonly props: Group[] = [];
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

  /** One frame, as the district would do it. */
  advance(seconds: number, isCalm = false): boolean {
    const hasChanged = this.show?.advance(seconds, isCalm) ?? false;
    const hasMoved = this.view.advance(isCalm ? undefined : seconds);
    this.show?.followCamera();
    return hasChanged || hasMoved;
  }
}

/**
 * A board with everybody on the given pads.
 * @param stepsLeft How far everybody still has to walk.
 */
export function createBoard(
  pads: readonly number[],
  {
    stepsLeft = 0,
    ...changes
  }: Partial<BoardView> & { stepsLeft?: number } = {},
): BoardView {
  return {
    you: 0,
    round: 1,
    rounds: 5,
    phase: "PADS",
    figures: pads.map((pad) => ({ pad, cash: 10, stepsLeft })),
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
  const thoughts = new Map<number, number>();
  let contestEndsAt: number | undefined;
  let last = "";
  for (let now = 0; !board.placements; now += tickMs) {
    board.advance(now);
    for (let figure = 0; figure < figureCount; figure++) {
      const decision = board.decisionOf(figure);
      if (!decision) {
        thoughts.delete(figure);
        continue;
      }
      const until = thoughts.get(figure) ?? now + thoughtMs * (0.5 + random());
      thoughts.set(figure, until);
      if (now < until) continue;
      thoughts.delete(figure);
      const choice = chooseForBot(board.viewFor(figure), random);
      board.decide(figure, decision.kind, choice);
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
