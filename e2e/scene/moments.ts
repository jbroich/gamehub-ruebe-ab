/**
 * Plays the example of a minigame and shows single moments of it. The same
 * moment is always the same picture, so `scene.spec.ts` notices any drift. What
 * it understands in its address:
 *
 *     game=shredder  which one, by its name in `examples/list.ts`
 *     figures=6      another number of them than in the reference image
 *     seed=3         another round than in the reference image
 *     characters=5,2 others than in the reference image
 *     own=3          seen by somebody else than in the reference image
 */
import { Feedback } from "../../src/client/minigames/frame/feedback.ts";
import { minigames as looks } from "../../src/client/minigames/list.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import type { FrameStatistics } from "../../src/client/scene/ink/ink-renderer.ts";
import { MinigameScene } from "../../src/client/scene/minigame/minigame-scene.ts";
import { minigames } from "../../src/server/minigames/list.ts";
import { stepMs, stepsPerSecond } from "../../src/shared/movement.ts";
import { compareImages, type Difference } from "./compare-images.ts";
import { examples } from "./examples/list.ts";

export interface MomentRequest {
  /** Up to which step the game is played. Before the first one, it is explained. */
  step: number;
  width: number;
  height: number;
}

declare global {
  interface Window {
    moments: {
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
const game = query.get("game") ?? "";
const example = examples[game];
const minigame = minigames.find(({ id }) => id === game);
const look = looks[game];
if (!example || !minigame || !look) throw new Error(`There is no ${game}`);
const seed = Number(query.get("seed") ?? example.seed);
const figureCount = Number(query.get("figures") ?? example.figureCount);
const own = Number(query.get("own") ?? example.own);
const characters = query.get("characters")?.split(",").map(Number);
const everybody = Array.from({ length: figureCount }, (_, index) => index);

const { rules } = minigame.create({
  figureCount,
  random: example.createRandom(seed),
});
const describePrivately = () => rules.privateDetailsFor?.(own);
const round = look.start(rules.details, figureCount, describePrivately());
round.join?.(own);
const steer = example.steer(rules);
const feedback = new Feedback({ round, own, figureCount });

const canvas = document.createElement("canvas");
document.body.append(canvas);
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");

let { pawns } = rules;
let played = 0;
let moment: Moment = {
  phase: "EXPLAINING",
  startsIn: 3,
  step: 0,
  seenStep: 0,
  pawns: round.arrange?.(pawns) ?? pawns,
  winners: [],
};
const scene = new MinigameScene(canvas, context, {
  ...(await round.loadScenery()),
  characters: (characters ?? example.characters ?? everybody).slice(
    0,
    figureCount,
  ),
  own,
  readMoment: () => moment,
  feedback,
  teams: round.teams,
});

function playStep(): void {
  played++;
  if (!rules.isOver) pawns = rules.step(pawns, steer(pawns, played), played);
  // Like in the frame, everybody only stands around from here on.
  else pawns = rules.step(pawns, [], played);
  round.update(rules.details, describePrivately());
  const { isOver } = rules;
  moment = {
    phase: isOver ? "RANKING" : "PLAYING",
    startsIn: 0,
    step: played,
    seenStep: played,
    pawns: round.arrange?.(pawns) ?? pawns,
    winners: isOver ? (rules.rank()[0] ?? []) : [],
  };
  feedback.update(moment, played * stepMs);
}

function show({ step, width, height }: MomentRequest) {
  if (canvas.width !== width || canvas.height !== height) {
    scene.resize(width, height);
  }
  while (played < step) {
    playStep();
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

window.moments = {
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
