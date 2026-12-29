/**
 * Plays a minigame in its real scene, without drawing it, and measures how far
 * the boots of everybody who stands are above whatever is below them. It is what
 * `feet.spec.ts` looks at, so that nobody hangs in the air. What it understands
 * in its address:
 *
 *     game=crate-chain  which one, by its name in `examples/list.ts`
 *     figures=6         another number of them than in the reference image
 *     wild              everybody hits the keys like a monkey, and so ends up on
 *                       crates and edges where no script would lead them
 */
import { type Object3D, Vector3 } from "three";
import { characterNameOf } from "../../src/client/characters.ts";
import { minigames as looks } from "../../src/client/minigames/list.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import type { Action } from "../../src/client/scene/figures/animation.ts";
import { MinigameScene } from "../../src/client/scene/minigame/minigame-scene.ts";
import { minigames } from "../../src/server/minigames/list.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { examples } from "./examples/list.ts";
import { Ground } from "./ground.ts";
import { createSoles } from "./soles.ts";

/** What somebody did while standing, and how often there was air below. */
export interface Stay {
  readonly phase: Moment["phase"];
  readonly action: Action;
  readonly name: string;
  samples: number;
  floating: number;
  /** In meters, the most there was. */
  gap: number;
}

declare global {
  interface Window {
    feet: { measure: () => Stay[] };
  }
}

/** In meters. Outlines are thicker than that. */
const allowedGap = 0.07;
/** Whoever just landed or stopped still moves the legs. */
const settlingSteps = 12;
/** In meters. Whoever is further below the ground has fallen through it. */
const deepest = 1;
const stepsBetweenSamples = 24;
/** Longer than any game takes, together with the end of it. */
const mostSteps = 60 * stepsPerSecond;
const stepsAfterwards = 90;

const query = new URLSearchParams(location.search);
const game = query.get("game") ?? "";
const example = examples[game];
const minigame = minigames.find(({ id }) => id === game);
const look = looks[game];
if (!example || !minigame || !look) throw new Error(`There is no ${game}`);
const figureCount = Number(query.get("figures") ?? example.figureCount);
const isWild = query.has("wild");
const everybody = Array.from({ length: figureCount }, (_, index) => index);

const { rules } = minigame.create({
  figureCount,
  random: example.createRandom(example.seed),
});
const describePrivately = () => rules.privateDetailsFor?.(example.own);
const round = look.start(rules.details, figureCount, describePrivately());
round.join?.(example.own);

const canvas = document.createElement("canvas");
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");

let { pawns } = rules;
let moment: Moment = {
  phase: "EXPLAINING",
  startsIn: 3,
  step: 0,
  seenStep: 0,
  pawns,
  winners: [],
};
const scene = new MinigameScene(canvas, context, {
  ...(await round.loadScenery()),
  characters: everybody,
  own: example.own,
  readMoment: () => moment,
});
const { figures } = scene;
const soles = figures.map((figure, position) =>
  createSoles(characterNameOf(position), figure),
);
const root = findRoot(figures[0]?.object);
const bodies = new Set<Object3D>(figures.map(({ object }) => object));
const ground = new Ground((object) => !bodies.has(object));

/** With nothing below the feet, but the ground right above them. */
function isInTheGround(places: readonly Vector3[]): boolean {
  if (Math.min(...ground.gapsBelow(places)) < Infinity) return false;
  const above = places.map(({ x, y, z }) => new Vector3(x, y + deepest, z));
  return Math.min(...ground.gapsBelow(above)) < deepest;
}

function findRoot(object?: Object3D): Object3D {
  if (!object) throw new Error("Nobody takes part");
  return object.parent ? findRoot(object.parent) : object;
}

function createMonkeys(): (pawns: readonly Pawn[], step: number) => Input[] {
  const random = createRandom(7);
  let inputs = everybody.map(() => idle);
  return (_, step) => {
    if (step % 11 === 1) {
      inputs = everybody.map(() => ({
        x: Math.floor(random() * 3) - 1,
        z: Math.floor(random() * 3) - 1,
        jump: random() < 0.3,
        shove: random() < 0.15,
      }));
    }
    return inputs;
  };
}

function measure(): Stay[] {
  const steer = isWild ? createMonkeys() : example?.steer(rules);
  if (!steer) throw new Error("Nobody knows what to do");
  const stays = new Map<string, Stay>();
  /** For how many steps everybody has been standing at the same height. */
  const resting = everybody.map(() => settlingSteps);

  const sample = () => {
    ground.update(root);
    figures.forEach((figure, position) => {
      const pawn = pawns[position];
      if (!pawn || hasFallen(pawn) || !figure.object.visible) return;
      if ((resting[position] ?? 0) < settlingSteps) return;
      const places = (soles[position] ?? []).map((findPlace) => findPlace());
      // A mole that was caught is stuck in the earth, with its feet below it.
      const isStuck = isInTheGround(places);
      const gap = isStuck ? 0 : Math.min(...ground.gapsBelow(places));
      const { phase } = moment;
      const { action } = figure;
      const name = characterNameOf(position);
      const key = [phase, action, name].join();
      const before = stays.get(key) ?? {
        ...{ phase, action, name },
        ...{ samples: 0, floating: 0, gap: 0 },
      };
      before.samples++;
      if (gap > allowedGap) before.floating++;
      before.gap = Math.max(before.gap, gap);
      stays.set(key, before);
    });
  };

  const pass = (steps: number) => {
    for (let step = 0; step < steps; step++) scene.advance(1 / stepsPerSecond);
  };
  for (let round = 0; round < 4; round++) {
    pass(round === 0 ? 40 : 11);
    sample();
  }

  let afterwards = 0;
  for (let step = 1; step < mostSteps && afterwards < stepsAfterwards; step++) {
    if (rules.isOver) afterwards++;
    const before = pawns;
    pawns = rules.step(pawns, rules.isOver ? [] : steer(pawns, step), step);
    round.update(rules.details, describePrivately());
    const { isOver } = rules;
    moment = {
      phase: isOver ? "RANKING" : "PLAYING",
      startsIn: 0,
      step,
      seenStep: step,
      pawns: round.arrange?.(pawns) ?? pawns,
      winners: isOver ? (rules.rank()[0] ?? []) : [],
    };
    pawns.forEach(({ y, velocityY, staggerSteps }, position) => {
      const isSteady =
        velocityY === 0 &&
        staggerSteps === 0 &&
        Math.abs(y - (before[position]?.y ?? y)) < 0.1;
      resting[position] = isSteady ? (resting[position] ?? 0) + 1 : 0;
    });
    scene.advance(1 / stepsPerSecond);
    if (step % (isOver ? 11 : stepsBetweenSamples) === 0) sample();
  }
  return [...stays.values()];
}

window.feet = { measure };
