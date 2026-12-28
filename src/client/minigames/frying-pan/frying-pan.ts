import {
  createFryingPanPawns,
  findPain,
  findWave,
  fryingPan as rules,
  type FryingPanDetails,
  isGlowing,
  Pan,
} from "../../../shared/minigames/frying-pan.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Meter, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatFryingPan } from "./flat-picture.ts";
import { createFryingPanSounds } from "./sounds.ts";

const newsSteps = 1.8 * stepsPerSecond;

export const fryingPan: Minigame = {
  title: "Bratfett",
  motto: "Bleib auf den Stellen, die nicht glühen",
  explanation:
    "Gleich glüht die ganze Pfanne, nur ein paar Stellen nicht. Platz ist dort selten für alle. Wer daneben steht, verbrennt sich die Füße, und am Ende zählt jede Blase doppelt. Die wenigsten Blasen gewinnen.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen. Die Pfanne steht schief" },
    { keys: "Umschalt oder J", meaning: "Schubsen, runter von der Stelle" },
    { keys: "Leertaste", meaning: "Springen, das spart oft eine Blase" },
  ],
  verdicts: { winner: "Zarte Füße", others: "Kross gebraten" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    const pan = new Pan(details as FryingPanDetails);
    return {
      move: pan.move,
      waitingPawns: createFryingPanPawns(figureCount),
      update(news) {
        pan.details = news as FryingPanDetails;
      },
      readMeter: ({ step }) => readMeter(step),
      describePawn: (position, { pawns }) =>
        describeBlisters(pawns[position]?.blisters ?? 0),
      tellNews: ({ phase, step }) => tellNews(phase, step),
      async loadScenery() {
        const { buildFryingPanScenery, fieldOfView } =
          await import("../../scene/frying-pan/frying-pan-scenery.ts");
        return { build: buildFryingPanScenery(pan), fieldOfView };
      },
      flatPicture: createFlatFryingPan(pan),
      sounds: createFryingPanSounds(),
    };
  },
};

function describeBlisters(count: number): string {
  if (count === 0) return "keine Blase";
  return count === 1 ? "1 Blase" : `${count} Blasen`;
}

function readMeter(step: number): Meter {
  const wave = findWave(step);
  const number = (wave?.number ?? 0) + 1;
  const isDouble = findPain(step) > 1;
  if (isGlowing(step)) {
    return { value: "Autsch!", caption: isDouble ? "doppelt" : "es glüht" };
  }
  if (wave && step < wave.glowsAt) {
    const seconds = (wave.glowsAt - step) / stepsPerSecond;
    const value = seconds.toFixed(1).replace(".", ",");
    return { value, caption: isDouble ? "zählt doppelt" : "bis es glüht" };
  }
  return { value: `${number}/${rules.waveCount}`, caption: "geschafft" };
}

function tellNews(phase: Moment["phase"], step: number): string {
  const wave = findWave(step);
  const isNews =
    phase === "PLAYING" &&
    wave?.number === rules.firstDouble &&
    step < wave.from + newsSteps;
  return isNews ? "Volle Flamme! Jede Blase zählt doppelt." : "";
}
