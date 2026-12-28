/**
 * The stage of the winner without the game before it, one moment after the other.
 * `finale.spec.ts` measures here whether everybody stands on something, and
 * `render-finale.ts` takes its pictures.
 */
import { Group } from "three";
import { planFinale } from "../../src/client/minigames/finale/plan.ts";
import { characterNameOf } from "../../src/client/characters.ts";
import { createFigure } from "../../src/client/scene/figures/cast.ts";
import { FinaleStage } from "../../src/client/scene/finale/finale-stage.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import {
  type FrameStatistics,
  InkRenderer,
} from "../../src/client/scene/ink/ink-renderer.ts";
import { minigameScale } from "../../src/client/scene/minigame/sizes.ts";
import { Ground } from "./ground.ts";
import { createSoles } from "./soles.ts";

export interface FinaleRequest {
  /** By their position in `gang`, in the order of the pawns. */
  readonly characters: readonly number[];
  /** Positions of the pawns, from best to worst. */
  readonly groups: readonly (readonly number[])[];
  /** How long the whole end takes. */
  readonly total: number;
  readonly isCalm?: boolean;
}

export interface Gap {
  readonly name: string;
  readonly action: string;
  readonly seconds: number;
  /** In meters, between the lowest sole and whatever is below it. */
  readonly gap: number;
}

declare global {
  interface Window {
    finale: {
      /** `seconds` are counted from the end of the game. */
      draw: (
        request: FinaleRequest & { width: number; height: number },
        seconds: readonly number[],
      ) => { pictures: string[]; work: FrameStatistics; buildMs: number };
      measureFeet: (request: FinaleRequest) => Gap[];
    };
  }
}

const frameSeconds = 1 / 30;
const canvas = document.createElement("canvas");
document.body.append(canvas);
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");
const renderer = new InkRenderer(canvas, context);

/** Everything a game would have built. Nothing is freed, a page is short-lived. */
function build({ characters }: FinaleRequest) {
  const materials = new InkMaterials();
  const baker = new Baker();
  const cast = characters.map(characterNameOf);
  const figures = cast.map((name) =>
    createFigure(name, baker, materials, minigameScale[name]),
  );
  const startedAt = performance.now();
  const stage = new FinaleStage({ baker, materials, cast, figures });
  const buildMs = performance.now() - startedAt;
  const root = new Group();
  root.add(stage.object, ...figures.map(({ object }) => object));
  stage.object.visible = true;
  return { cast, figures, stage, root, buildMs };
}

/** Lets time pass, and calls `look` whenever one of the moments is reached. */
function play(
  { groups, total, isCalm = false }: FinaleRequest,
  { stage }: ReturnType<typeof build>,
  moments: readonly number[],
  look: (seconds: number) => void,
): void {
  const plan = planFinale(total);
  let seconds = plan.stageAt;
  stage.advance({ seconds, plan, groups, coins: [] }, 0, isCalm);
  for (const moment of moments) {
    while (seconds < moment) {
      const step = Math.min(frameSeconds, moment - seconds);
      seconds += step;
      stage.advance({ seconds, plan, groups, coins: [] }, step, isCalm);
    }
    look(moment);
  }
}

let shown: Group | undefined;

window.finale = {
  draw(request, moments) {
    const show = build(request);
    if (shown) shown.visible = false;
    shown = show.root;
    renderer.add(show.root);
    const { width, height } = request;
    const { camera, framing } = show.stage;
    camera.setAspect(width / height);
    renderer.resize(width, height, camera.lineHeightAt(height));
    const pictures: string[] = [];
    let work: FrameStatistics = { drawCalls: 0, triangles: 0 };
    play(request, show, moments, () => {
      renderer.frame(framing);
      work = renderer.render(camera.camera);
      pictures.push(canvas.toDataURL());
    });
    return { pictures, work, buildMs: show.buildMs };
  },

  measureFeet(request) {
    const show = build(request);
    const { cast, figures, root } = show;
    const bodies = new Set(figures.map(({ object }) => object));
    const ground = new Ground((object) => !bodies.has(object as Group));
    const soles = figures.map((figure, position) =>
      createSoles(cast[position] ?? "KNARZ", figure),
    );
    const gaps: Gap[] = [];
    const moments = Array.from(
      { length: 24 },
      (_, index) => 1.5 + (index / 24) * (request.total - 1.5),
    );
    play(request, show, moments, (seconds) => {
      ground.update(root);
      figures.forEach(({ action }, position) => {
        const places = (soles[position] ?? []).map((findPlace) => findPlace());
        const gap = Math.min(...ground.gapsBelow(places));
        gaps.push({ name: cast[position] ?? "", action, seconds, gap });
      });
    });
    return gaps;
  },
};
