/**
 * One turn on the board, from its start to the first step, with a clock that
 * only moves when it is told to. `render-throws.ts` takes its pictures.
 */
import { characterNameOf } from "../../src/client/characters.ts";
import { BoardShow } from "../../src/client/scene/board/board-show.ts";
import { DistrictScene } from "../../src/client/scene/district-scene.ts";
import type { BoardEvent, BoardView, Dice } from "../../src/shared/board.ts";
import { watchMs } from "../../src/shared/board.ts";

export interface ThrowRequest {
  /** By their position in `gang`. The first one has the turn. */
  readonly characters: readonly number[];
  readonly pads: readonly number[];
  readonly dice: Dice;
  /** When somebody chooses the first die, after the throw began. */
  readonly pickedAt: number;
  readonly width: number;
  readonly height: number;
}

declare global {
  interface Window {
    throws: {
      /** `moments` are in milliseconds since the throw began. */
      draw: (request: ThrowRequest, moments: readonly number[]) => string[];
      nameOf: (character: number) => string;
    };
  }
}

const frameMs = 1000 / 60;
const canvas = document.createElement("canvas");
document.body.append(canvas);
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");
const scene = new DistrictScene(canvas, context);

window.throws = {
  nameOf: characterNameOf,
  draw({ characters, pads, dice, pickedAt, width, height }, moments) {
    scene.resize(width, height);
    const [pad = 0] = pads;
    const die = dice[0];
    const boardOf = (changes: Partial<BoardView>): BoardView => ({
      you: 0,
      round: 1,
      rounds: 5,
      tempo: "BRISK",
      phase: "ROLL",
      order: [...pads.keys()],
      figures: pads.map((place) => ({ pad: place, cash: 10 })),
      turfs: [],
      ...changes,
    });
    let now = 0;
    const show = new BoardShow(scene, boardOf({}), characters, () => now);
    const run = (until: number) => {
      while (now < until) {
        const step = Math.min(frameMs, until - now);
        now += step;
        scene.advance(step / 1000);
      }
    };
    const thrower = { figure: 0, stepsLeft: 0 };
    const say = (event: BoardEvent, changes: Partial<BoardView>) =>
      show.receive(boardOf(changes), [event]);
    run(1500);
    say({ type: "TURN_STARTED", figure: 0 }, { turn: thrower });
    run(now + watchMs.TURN_STARTED);
    say({ type: "ROLLED", figure: 0, dice }, { turn: { ...thrower, dice } });
    const startedAt = now;
    let isPicked = false;
    const pictures = moments.map((moment) => {
      if (moment > pickedAt && !isPicked) {
        run(startedAt + pickedAt);
        isPicked = true;
        const turn = { ...thrower, dice, picked: die, stepsLeft: die };
        say({ type: "PICKED", figure: 0, die }, { turn });
      }
      run(startedAt + moment);
      scene.render();
      // Has to happen in the same task, or the browser clears the canvas.
      return canvas.toDataURL("image/webp", 0.8);
    });
    show.close();
    for (const { object } of Object.values(scene.figures)) {
      object.visible = true;
    }
    return pad === undefined ? [] : pictures;
  },
};
