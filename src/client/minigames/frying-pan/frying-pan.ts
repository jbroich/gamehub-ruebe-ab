import {
  createFryingPanPawns,
  findWave,
  type FryingPanDetails,
  isCool,
  isGlowing,
  Pan,
} from "../../../shared/minigames/frying-pan.ts";
import { findDistance } from "../../../shared/minigames/circle.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Meter, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { Outlived } from "../outlived.ts";
import { fryingPanDemo } from "./demo.ts";
import { createFlatFryingPan } from "./flat-picture.ts";
import { createFryingPanSounds } from "./sounds.ts";

/** So long before it glows, whoever stands wrong gets nervous. */
const warnSteps = 0.65 * stepsPerSecond;

export const fryingPan: Minigame = {
  title: "Bratfett",
  motto: "Rette dich auf die blauen Stellen",
  goal: "Wer als Letztes in der Pfanne steht, gewinnt.",
  explanation:
    "Gleich glüht alles, nur die blauen Stellen nicht. Nach dreimal Verbrennen bist du durch.",
  demo: fryingPanDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen. Die Pfanne steht schief" },
    { keys: "Umschalt oder J", meaning: "Schubsen. Im Fett rutscht ihr beide" },
    { keys: "Leertaste", meaning: "Springen" },
  ],
  verdicts: { winner: "Noch saftig", others: "Gut durch" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return `${list} ${names.length === 1 ? "ist" : "sind"} durch.`;
  },

  start(details, figureCount) {
    const pan = new Pan(details as FryingPanDetails);
    const outlived = new Outlived();
    const alarm = new Alarm(pan);
    return {
      move: pan.move,
      waitingPawns: createFryingPanPawns(figureCount),
      join(own) {
        alarm.own = own;
      },
      update(news) {
        pan.details = news as FryingPanDetails;
      },
      readMeter: ({ step }) => readMeter(step),
      describePawn: (position, { pawns }) =>
        states[pawns[position]?.blisters ?? 0] ?? "",
      readScore: (position, moment) => outlived.readScore(position, moment),
      findHappenings: (moment, before) => [
        ...findBurns(moment, before),
        ...alarm.findWarnings(moment),
      ],
      findTarget: (own, moment) => findCoolPlace(pan, own, moment),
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

/** By the number of blisters. */
const states = ["roh", "angebraten", "fast durch", "durch"] as const;
const cries = ["Knapp!", "Autsch!", "Heiß!", "Durch!"] as const;

function readMeter(step: number): Meter {
  const wave = findWave(step);
  if (isGlowing(step)) return { value: "Autsch!", caption: "es glüht" };
  if (!wave || step >= wave.coolsAt) {
    return { value: "Puh", caption: "kühlt ab" };
  }
  const seconds = (wave.glowsAt - step) / stepsPerSecond;
  const value = seconds.toFixed(1).replace(".", ",");
  return { value, caption: "bis es glüht" };
}

function findBurns(moment: Moment, before: Moment): Happening[] {
  return moment.pawns.flatMap(({ burntAt, blisters = 0 }, position) => {
    const isNews =
      burntAt !== undefined &&
      burntAt !== before.pawns[position]?.burntAt &&
      moment.step - burntAt < stepsPerSecond;
    return isNews ? [{ kind: "HIT", position, text: cries[blisters] }] : [];
  });
}

/** Tells the own player once per wave that this is not the place to be. */
class Alarm {
  own = -1;
  readonly #pan: Pan;
  #warnedIn = -1;

  constructor(pan: Pan) {
    this.#pan = pan;
  }

  findWarnings({ phase, pawns, step }: Moment): Happening[] {
    const pawn = pawns[this.own];
    const wave = findWave(step);
    if (phase !== "PLAYING" || !pawn || !wave) return [];
    const isSoon = step < wave.glowsAt && wave.glowsAt - step < warnSteps;
    const isSafe = hasFallen(pawn) || isCool(pawn, this.#pan.spotsAt(step));
    if (!isSoon || isSafe || this.#warnedIn === wave.number) return [];
    this.#warnedIn = wave.number;
    return [{ kind: "WARN", position: this.own, text: "Runter da!" }];
  }
}

/** The closest cool spot, except for whoever is already in one. */
function findCoolPlace(
  pan: Pan,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  const spots = pan.spotsAt(step);
  if (!pawn || isCool(pawn, spots)) return undefined;
  const [closest] = spots.toSorted(
    (one, other) => findDistance(one, pawn) - findDistance(other, pawn),
  );
  return closest && [closest.x, 0, closest.z];
}
