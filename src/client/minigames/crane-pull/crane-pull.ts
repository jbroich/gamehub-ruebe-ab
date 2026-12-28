import {
  cranePull as rules,
  type CranePullDetails,
  createCranePawns,
  findHeights,
  moveAtCrane,
  teamOf,
  type Verdict,
} from "../../../shared/minigames/crane-pull.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { anvilY, hammerZ } from "../../scene/crane-pull/measures.ts";
import type { Happening, Minigame, ScenePlace, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { cranePullDemo } from "./demo.ts";
import { createFlatCrane } from "./flat-picture.ts";
import { findHammer } from "./hammer.ts";
import { findTiming, freshSteps } from "./timings.ts";

const teamNames = ["Frühschicht", "Spätschicht"] as const;

export const cranePull: Minigame = {
  title: "Kranziehen",
  motto: "Zieht im Takt. Wer rauskommt, zieht die eigene Kiste runter",
  goal: "Zieht eure Kiste vor dem anderen Team nach oben.",
  demo: cranePullDemo,
  explanation:
    "Zieht alle zugleich, genau wenn die Ramme aufschlägt. Bei einem roten Kreuz klemmt sie, dann Finger weg vom Seil.",
  keys: [{ keys: "Leertaste", meaning: "Am Seil ziehen" }],
  verdicts: { winner: "Oben ist oben", others: "Hängt noch" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    let known = details as CranePullDetails;
    const readDetails = () => known;
    const teams = teamNames.map((name, team): Team => ({
      name,
      task: `Eure Kiste hängt ${team === 0 ? "links" : "rechts"}.`,
      keys: [],
      positions: Array.from({ length: figureCount }, (_, at) => at).filter(
        (position) => teamOf(position, figureCount) === team,
      ),
    }));
    return {
      move: moveAtCrane,
      waitingPawns: createCranePawns(figureCount),
      teams,
      update(news) {
        known = news as CranePullDetails;
      },
      readMeter: ({ step }) => ({
        value: `${secondsLeft(step)} s`,
        caption: "bis Feierabend",
      }),
      readScore(position, { seenStep }) {
        const heights = findHeights(known.verdicts, seenStep);
        const value = toPercent(heights[teamOf(position, figureCount)]);
        return { value, goal: 100, text: `${value} %` };
      },
      findHappenings: (moment, before) => findHappenings(known, moment, before),
      // Nobody has to go anywhere, but everybody has to look at the hammer.
      findTarget: (own, { step }) =>
        own >= 0 && step < rules.prelude ? hammerPlace : undefined,
      describePawn: (position, moment) =>
        describePawn(known.verdicts, position, moment),
      tellNews: ({ seenStep }) => tellNews(known.verdicts, seenStep),
      async loadScenery() {
        const { buildCraneScenery, fieldOfView } =
          await import("../../scene/crane-pull/crane-scenery.ts");
        return { build: buildCraneScenery(readDetails), fieldOfView };
      },
      flatPicture: createFlatCrane(readDetails),
    };
  },
};

/** Above whatever the hammer hits. */
const hammerPlace: ScenePlace = [0, anvilY + 0.4, hammerZ];

function secondsLeft(step: number): number {
  return Math.max(0, Math.ceil((rules.duration - step) / stepsPerSecond));
}

/** What came of every pull, and a warning before the hammer gets stuck. */
function findHappenings(
  { beats, verdicts }: CranePullDetails,
  { seenStep }: Moment,
  { seenStep: seenBefore }: Moment,
): Happening[] {
  const isNews = ({ step }: Verdict) => step > seenBefore && step <= seenStep;
  const happenings = verdicts
    .filter(isNews)
    .flatMap(({ timings }) => Object.entries(timings))
    .flatMap(([key, timing]): Happening[] => {
      const position = Number(key);
      // The sign at every rope says how well somebody pulled.
      if (typeof timing === "number") return [{ kind: "BRING", position }];
      if (timing === "MISSED") return [];
      return [{ kind: "LOSE", position, text: "Stolpert!" }];
    });
  const [now, before] = [seenStep, seenBefore].map(
    (step) => findHammer(beats, step).isStuck,
  );
  if (now && !before) happenings.push({ kind: "WARN", at: hammerPlace });
  return happenings;
}

function toPercent(height: number): number {
  const share = (height - rules.start) / (rules.top - rules.start);
  return Math.min(100, Math.round(share * 100));
}

/** Closer to the blow than this, nobody feels a difference. */
const exact = 1.5;

function describePawn(
  verdicts: readonly Verdict[],
  position: number,
  { phase, seenStep, winners }: Moment,
): string {
  if (phase === "EXPLAINING") return "macht sich warm";
  if (phase === "COUNTDOWN") return "packt das Seil";
  if (phase === "RANKING") {
    return winners.includes(position) ? "zieht alle ab" : "hat Blasen";
  }
  const { timing } = findTiming(verdicts, position, seenStep) ?? {};
  if (timing === undefined) return "hält das Seil";
  if (timing === "MISSED") return "pennt";
  if (timing === "SLIPPED") return "stolpert";
  if (Math.abs(timing) <= exact) return "genau drauf";
  return timing < 0 ? "etwas früh" : "etwas spät";
}

/** Who has just taken the lead. */
export function tellNews(
  verdicts: readonly Verdict[],
  seenStep: number,
): string {
  let leader = 0;
  let news = "";
  for (const { step, heights } of verdicts) {
    if (step > seenStep) break;
    const [left, right] = heights;
    const now = Math.sign(left - right);
    if (now === 0 || now === leader) continue;
    const isOvertaking = leader !== 0 && seenStep - step < 2 * freshSteps;
    news = isOvertaking ? `${teamNames[now > 0 ? 0 : 1]} zieht vorbei!` : news;
    leader = now;
  }
  return news;
}
