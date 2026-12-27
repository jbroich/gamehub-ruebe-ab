/**
 * Plays Häcksler with fixed inputs and shows single moments of it. The same
 * moment is always the same picture, so `scene.spec.ts` notices any drift.
 */
import type { Moment } from "../../src/client/minigames/moment.ts";
import type { FrameStatistics } from "../../src/client/scene/ink/ink-renderer.ts";
import { MinigameScene } from "../../src/client/scene/minigame/minigame-scene.ts";
import {
  buildShredderScenery,
  fieldOfView,
} from "../../src/client/scene/shredder/shredder-scenery.ts";
import {
  Belt,
  createShredderPawns,
} from "../../src/shared/minigames/shredder.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../src/shared/movement.ts";
import { compareImages, type Difference } from "./compare-images.ts";

export interface MomentRequest {
  /** Up to which step the game is played. Before the first one, it is explained. */
  step: number;
  width: number;
  height: number;
}

declare global {
  interface Window {
    shredder: {
      draw: (
        request: MomentRequest,
        type: string,
      ) => { picture: string; work: FrameStatistics };
      check: (
        step: number,
        reference: string,
      ) => Promise<{ difference: Difference; picture: string }>;
    };
  }
}

const query = new URLSearchParams(location.search);
const seed = Number(query.get("seed") ?? 7);
const figureCount = Number(query.get("figures") ?? 4);
const belt = new Belt(seed, figureCount);
const canvas = document.createElement("canvas");
document.body.append(canvas);
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");

/** After so many steps, somebody gives up. Only the own figure never does. */
const energy = [300, Infinity, 190, 40, 90, 240];

/** Everybody runs and jumps over what is in the way, as long as they can. */
function inputsAt(step: number, pawns: readonly Pawn[]): Input[] {
  return pawns.map((pawn, position) => {
    const next = belt
      .itemsAt(step)
      .filter(
        (item) =>
          item.z - item.halfDepth > pawn.z &&
          Math.abs(item.x - pawn.x) < item.halfWidth + 0.5,
      )
      .toSorted((one, other) => one.z - other.z)[0];
    const gap = next ? next.z - next.halfDepth - pawn.z - 0.5 : Infinity;
    const isTired = step > (energy[position] ?? 0);
    return {
      ...idle,
      x: 0,
      z: isTired ? 0 : 1,
      jump: gap < 1.3 && !isTired,
    };
  });
}

let pawns: readonly Pawn[] = createShredderPawns(seed, figureCount);
let played = 0;
let moment: Moment = {
  phase: "EXPLAINING",
  startsIn: 3,
  step: 0,
  pawns,
  winners: [],
};
const scene = new MinigameScene(canvas, context, {
  characters: Array.from({ length: figureCount }, (_, index) => index),
  own: 1,
  fieldOfView,
  build: buildShredderScenery(belt),
  readMoment: () => moment,
});

function show({ step, width, height }: MomentRequest) {
  if (canvas.width !== width || canvas.height !== height) {
    scene.resize(width, height);
  }
  while (played < step) {
    played++;
    pawns = belt.move(pawns, inputsAt(played, pawns), played);
    const left = pawns.flatMap((pawn, at) => (hasFallen(pawn) ? [] : [at]));
    if (left.length <= 1 && belt.stopsAt === Infinity) {
      belt.stopsAt = played + 20;
    }
    const isOver = left.length <= 1;
    moment = {
      phase: isOver ? "RANKING" : "PLAYING",
      startsIn: 0,
      step: played,
      pawns,
      winners: isOver ? left : [],
    };
    scene.advance(1 / stepsPerSecond);
  }
  if (step === 0) {
    // The camera is there after two seconds.
    for (let frame = 0; frame < 60; frame++) {
      scene.advance(1 / stepsPerSecond);
    }
  }
  return scene.render();
}

window.shredder = {
  draw(request, type) {
    const work = show(request);
    // At quality 1, WebP is lossless and smaller than PNG.
    return { picture: canvas.toDataURL(type, 1), work };
  },
  async check(step, reference) {
    const image = new Image();
    image.src = reference;
    await image.decode();
    show({ step, width: image.width, height: image.height });
    // Has to happen in the same task, afterwards the browser clears the canvas.
    const picture = canvas.toDataURL();
    return { difference: compareImages(canvas, image), picture };
  },
};
