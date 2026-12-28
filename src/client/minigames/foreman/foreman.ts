import {
  createForemanPawns,
  foreman as rules,
  type ForemanDetails,
  frontX,
  Shift,
  shiftSteps,
} from "../../../shared/minigames/foreman.ts";
import {
  hasFallen,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { KeyHelp, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatForeman } from "./flat-picture.ts";
import { rideAlong } from "./ride.ts";
import { createForemanSounds } from "./sounds.ts";

const leaderKeys: readonly KeyHelp[] = [
  { keys: "W, S oder ↑, ↓", meaning: "Zu einer anderen Bahn fahren" },
  { keys: "Leertaste", meaning: "Kiste oder Fass, kostet 1" },
  { keys: "Umschalt oder J", meaning: "Kühlschrank, kostet 3" },
];
const crewKeys: readonly KeyHelp[] = [
  { keys: "D oder →", meaning: "Rennen, weg vom Container" },
  { keys: "W, S oder ↑, ↓", meaning: "Ausweichen" },
  { keys: "Leertaste", meaning: "Springen, außer am Kühlschrank" },
  { keys: "Umschalt oder J", meaning: "Kollegen schubsen, auch vor" },
];

export const foreman: Minigame = {
  title: "Schichtleiter",
  motto: "Alles Gute kommt von oben. Kühlschränke auch",
  explanation:
    "Oben wird geschmissen, unten wird gerannt. Zum Schluss dreht das Band auf.",
  keys: [],
  verdicts: { winner: "Feierabend!", others: "Überstunden" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return names.length === 1
      ? `${list} liegt im Container.`
      : `${list} liegen im Container.`;
  },

  start(details, figureCount) {
    const shift = new Shift(figureCount);
    shift.update(details as ForemanDetails);
    return {
      move: shift.move,
      waitingPawns: createForemanPawns(figureCount),
      update: (news) => shift.update(news as ForemanDetails),
      adjust: (pawn, seenStep, step) => rideAlong(pawn, shift, seenStep, step),
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(
            (shiftSteps - Math.min(step, shift.stopsAt)) / stepsPerSecond,
          ),
        ),
        caption: "bis Feierabend",
      }),
      teams: createTeams(shift.leaderCount, figureCount),
      describePawn: (position, moment) => describePawn(position, moment, shift),
      async loadScenery() {
        const { buildForemanScenery, fieldOfView } =
          await import("../../scene/foreman/foreman-scenery.ts");
        return { build: buildForemanScenery(shift), fieldOfView };
      },
      flatPicture: createFlatForeman(shift),
      sounds: createForemanSounds(shift),
    };
  },
};

function createTeams(leaderCount: number, figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  return [
    {
      name: "Schichtleitung",
      task: "Alle müssen vom Band, bevor Feierabend ist.",
      keys: leaderKeys,
      positions: everybody.slice(0, leaderCount),
    },
    {
      name: "Belegschaft",
      task: "Einer muss bis Feierabend auf dem Band bleiben.",
      keys: crewKeys,
      positions: everybody.slice(leaderCount),
    },
  ];
}

/** Closer to the end than this, it already smells of garbage. */
const dangerX = -1.9;

function describePawn(
  position: number,
  { phase, pawns, winners, step }: Moment,
  shift: Shift,
): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  const isLeader = position < shift.leaderCount;
  if (phase === "EXPLAINING") return isLeader ? "sitzt oben" : "steht unten";
  if (phase === "RANKING") {
    if (hasFallen(pawn)) return "im Container";
    if (!isLeader) return "hat Feierabend";
    return winners.includes(position) ? "reibt sich die Hände" : "ist bedient";
  }
  if (isLeader) {
    const store = Math.floor(shift.storeAt(position, step));
    return store === 0 ? "Lager leer" : `${store} auf Lager`;
  }
  return describeCrew(pawn);
}

function describeCrew(pawn: Pawn): string {
  if (hasFallen(pawn)) return "im Container";
  if (pawn.staggerSteps > 0) return "wird geschubst";
  if (pawn.y > 0) return isRiding(pawn) ? "fährt mit" : "im Sprung";
  if (pawn.x < dangerX) return "fast im Müll";
  return pawn.x > frontX / 2 ? "rennt vorn" : "fällt zurück";
}

function isRiding({ y, velocityY }: Pawn): boolean {
  const { crate, barrel, fridge } = rules;
  const heights: number[] = [crate.height, barrel.height, fridge.height];
  return velocityY === 0 && heights.includes(y);
}
