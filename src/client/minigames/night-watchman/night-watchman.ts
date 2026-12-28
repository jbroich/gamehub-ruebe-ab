import {
  createNightPawns,
  createNightWalk,
  isFleeing,
  nightWatchman as rules,
  type NightNews,
  type NightWatchmanDetails,
  type Place,
  type Thief,
  type WatchEvent,
} from "../../../shared/minigames/night-watchman.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { nightWatchmanDemo } from "./demo.ts";
import { createFlatNightWatchman } from "./flat-picture.ts";

export const nightWatchman: Minigame = {
  title: "Nachtwächter",
  motto: "Schleich voran, wenn er schläft. Erstarre, wenn er sich umdreht",
  goal: "Bring die meisten Säcke am Wächter vorbei.",
  demo: nightWatchmanDemo,
  explanation:
    "Schleich zur Kasse und mit einem Sack zurück zum Ausgang. Dreht er sich um, erstarre: Wen er im Licht zucken sieht, der fliegt raus.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Schleichen" },
    { keys: "Leertaste halten", meaning: "Rennen, macht Krach" },
    { keys: "Umschalt oder J", meaning: "Schubsen" },
  ],
  verdicts: { winner: "Volle Säcke", others: "Leere Taschen" },

  // Nobody ever is.
  describeExit: () => "",

  start(details) {
    let known = details as NightWatchmanDetails;
    const readDetails = () => known;
    /** What was told already, because some of it has no step of its own. */
    let told = known.thieves;
    return {
      move: createNightWalk(readDetails),
      waitingPawns: createNightPawns(known.lanes),
      update(news) {
        known = news as NightWatchmanDetails;
      },
      readMeter: ({ step }) => ({
        value: formatTime(Math.max(0, rules.duration - step) / stepsPerSecond),
        caption: "bis Schichtende",
      }),
      readScore: (position) => ({ value: known.thieves[position]?.bags ?? 0 }),
      findHappenings(moment, before) {
        const happenings = [
          ...compareThieves(told, known.thieves),
          ...findWarnings(known.watch, moment, before),
        ];
        told = known.thieves;
        return happenings;
      },
      findTarget: (own, moment) => findTarget(known, own, moment),
      describePawn: (position, moment) => describePawn(known, position, moment),
      tellNews: ({ seenStep }, names) => tellNews(known.news, seenStep, names),
      async loadScenery() {
        const { buildNightWatchmanScenery, fieldOfView } =
          await import("../../scene/night-watchman/night-watchman-scenery.ts");
        return { build: buildNightWatchmanScenery(readDetails), fieldOfView };
      },
      flatPicture: createFlatNightWatchman(readDetails),
    };
  },
};

/** Everything that has changed for somebody since the last look. */
function compareThieves(
  before: readonly Thief[],
  now: readonly Thief[],
): Happening[] {
  return now.flatMap((thief, position): Happening[] => {
    const last = before[position];
    if (!last) return [];
    if (thief.catches > last.catches) {
      return [{ kind: "HIT", position, text: "Erwischt!" }];
    }
    if (thief.bags > last.bags) return [{ kind: "BRING", position }];
    const isNew = thief.hasLoot && !last.hasLoot;
    return isNew ? [{ kind: "TAKE", position }] : [];
  });
}

/** Whenever he stirs, because nobody looks at him all the time. */
function findWarnings(
  watch: readonly WatchEvent[],
  { seenStep }: Moment,
  { seenStep: seenBefore }: Moment,
): Happening[] {
  const isStirring = watch.some(
    ({ step, state }) =>
      state === "STIRRING" && step > seenBefore && step <= seenStep,
  );
  const { x, z, height } = rules.chair;
  return isStirring ? [{ kind: "WARN", at: [x, height, z] }] : [];
}

/** To the closest loot, and with it to the exit. */
function findTarget(
  { thieves, dropped }: NightWatchmanDetails,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const [thief, pawn] = [thieves[own], pawns[own]];
  if (!thief || !pawn || isFleeing(thief, pawn, step)) return undefined;
  if (thief.hasLoot) return [rules.exitX - 0.5, 0, pawn.z];
  const { x, z, halfWidth } = rules.box;
  const box = { x: x - halfWidth - 0.4, z };
  const wayTo = (place: Place) =>
    Math.hypot(place.x - pawn.x, place.z - pawn.z);
  const [closest = box] = [box, ...dropped].toSorted(
    (one, other) => wayTo(one) - wayTo(other),
  );
  return [closest.x, 0, closest.z];
}

function describePawn(
  { thieves }: NightWatchmanDetails,
  position: number,
  { phase, pawns, step, winners }: Moment,
): string {
  const thief = thieves[position];
  const pawn: Pawn | undefined = pawns[position];
  if (!thief || !pawn) return "";
  if (phase === "EXPLAINING") return "auf Socken";
  if (phase === "COUNTDOWN") return "hält die Luft an";
  const bags = countBags(thief.bags);
  if (phase === "RANKING") {
    return winners.includes(position) ? `${bags}, satt` : bags;
  }
  if (isFleeing(thief, pawn, step)) return "erwischt!";
  if (step <= (thief.restsUntil ?? 0)) return "schlottert";
  return thief.hasLoot ? `${bags} + 1` : bags;
}

function countBags(count: number): string {
  if (count === 0) return "kein Sack";
  return count === 1 ? "1 Sack" : `${count} Säcke`;
}

/** So long, news are news. */
const newsSteps = 1.7 * stepsPerSecond;

export function tellNews(
  news: readonly NightNews[],
  seenStep: number,
  names: readonly string[],
): string {
  const latest = news.findLast(({ step }) => step <= seenStep);
  if (!latest || seenStep - latest.step > newsSteps) return "";
  const name = names[latest.position] ?? "";
  if (latest.kind === "SAFE") return `${name} hat einen Sack draußen.`;
  return latest.hadLoot
    ? `Erwischt! ${name} lässt den Sack fallen.`
    : `Erwischt! ${name} macht die Fliege.`;
}

function formatTime(seconds: number): string {
  return `0:${String(Math.ceil(seconds)).padStart(2, "0")}`;
}
