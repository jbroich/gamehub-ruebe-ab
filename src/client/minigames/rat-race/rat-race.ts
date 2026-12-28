import {
  createRats,
  ratRace as rules,
  readRat,
  Yard,
  type RatRaceDetails,
} from "../../../shared/minigames/rat-race.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatRatRace } from "./flat-picture.ts";
import { createRatRaceSounds } from "./sounds.ts";

export const ratRace: Minigame = {
  title: "Rattenrennen",
  motto: "Reite eine Ratte durch die Hindernisse im Hinterhof",
  explanation:
    "Die Ratte rennt von allein, und sie frisst, was stinkt. Wird sie gebissen, dreht sie durch: schneller, aber blind. Wer als Erstes im Kanal ist, gewinnt.",
  keys: [
    { keys: "W, S oder ↑, ↓", meaning: "Lenken. Sie hört meistens zu" },
    {
      keys: "Leertaste",
      meaning: "Springen. Und Tritte geben, wenn sie frisst",
    },
    { keys: "Umschalt oder J", meaning: "Zubeißen, wenn jemand daneben rennt" },
  ],
  verdicts: { winner: "Zuerst im Kanal", others: "Riecht nur nach Kanal" },

  // Nobody ever goes out, they only arrive late.
  describeExit: () => "",

  start(details) {
    const { seed, figureCount } = details as RatRaceDetails;
    const yard = new Yard(seed);
    return {
      move: yard.move,
      guessInput: (pawn) => readRat(pawn).keys,
      waitingPawns: createRats(seed, figureCount),
      update() {},
      readMeter,
      describePawn,
      tellNews,
      async loadScenery() {
        const { buildRatRaceScenery, fieldOfView } =
          await import("../../scene/rat-race/rat-race-scenery.ts");
        return { build: buildRatRaceScenery(yard), fieldOfView };
      },
      flatPicture: createFlatRatRace(yard),
      sounds: createRatRaceSounds(),
    };
  },
};

function readMeter({ pawns }: Moment) {
  const first = Math.max(...pawns.map(({ x }) => x));
  const left = Math.max(0, Math.ceil(rules.length - first));
  return { value: `${left} m`, caption: "bis zum Kanal" };
}

function describePawn(position: number, { phase, pawns }: Moment): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "EXPLAINING") return "sattelt auf";
  if (phase === "COUNTDOWN") return "hält sich fest";
  const { place, madness, appetite } = readRat(pawn);
  if (place > 0) return place === 1 ? "im Kanal" : `Platz ${place}`;
  if (pawn.staggerSteps > 0) return "im Müll";
  if (madness > 0) return "dreht durch";
  if (appetite > 0) return "Ratte frisst";
  if (pawn.y > 0) return "im Sprung";
  const rank = 1 + pawns.filter((other) => other.x > pawn.x).length;
  if (rank === 1) return "in Führung";
  return rank === pawns.length ? "Letzter Schwanz" : `auf Platz ${rank}`;
}

/** For so long, everybody may laugh about a bite. */
const newsSteps = 26;

function tellNews({ pawns, phase }: Moment, names: readonly string[]): string {
  if (phase !== "PLAYING") return "";
  const isBitten = (pawn: Pawn) =>
    readRat(pawn).madness > rules.madness.steps - newsSteps;
  const victim = pawns.findIndex(isBitten);
  return victim < 0 ? "" : `Die Ratte von ${names[victim]} dreht durch!`;
}
