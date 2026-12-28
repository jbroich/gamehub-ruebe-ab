import {
  cranePull as rules,
  type CranePullDetails,
  createCranePawns,
  findHeights,
  moveAtCrane,
  teamOf,
  type Verdict,
} from "../../../shared/minigames/crane-pull.ts";
import type { Meter, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatCrane } from "./flat-picture.ts";
import { findTiming, freshSteps } from "./timings.ts";

const teamNames = ["Frühschicht", "Spätschicht"] as const;

export const cranePull: Minigame = {
  title: "Kranziehen",
  motto: "Zieht im Takt. Wer rauskommt, zieht die eigene Kiste runter",
  explanation:
    "Zieht alle zugleich, genau wenn die Ramme aufschlägt. Zusammen hebt ihr viel mehr als jeder für sich. Wer danebenliegt, stolpert.",
  keys: [
    { keys: "Leertaste", meaning: "Ziehen, wenn die Ramme aufschlägt" },
    { keys: "Rotes Kreuz", meaning: "Sie klemmt. Finger weg vom Seil!" },
  ],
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
      readMeter: ({ seenStep }) =>
        readMeter(findHeights(known.verdicts, seenStep)),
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

/** Only the leading team, because two numbers next to each other are a clock. */
function readMeter([left, right]: readonly [number, number]): Meter {
  const value = `${toPercent(Math.max(left, right))} %`;
  if (left === right) return { value, caption: "Gleichstand" };
  return { value, caption: `${teamNames[left > right ? 0 : 1]} führt` };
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
