import {
  blackIce as rules,
  type BlackIceDetails,
  IceRink,
} from "../../../shared/minigames/black-ice.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatBlackIce } from "./flat-picture.ts";
import { findLeaders } from "./shown-blocks.ts";

export const blackIce: Minigame = {
  title: "Glatteis",
  motto: "Schieb Eis, am nächsten zum Dorsch gewinnt",
  explanation:
    "Alle schieben gleichzeitig, zwei Blöcke pro Durchgang. Am nächsten am Dorsch gibt 3 Punkte, dann 2, dann 1. Außen ist das Eis zu dünn, da bricht alles ein. Der letzte von drei Durchgängen zählt doppelt.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Zielen" },
    {
      keys: "Leertaste halten",
      meaning: "Schwung holen. Der Pfeil zeigt, wie weit es geht",
    },
    { keys: "Loslassen", meaning: "Schieben, und andere wegrempeln" },
  ],
  verdicts: { winner: "Eiskalt", others: "Ausgerutscht" },

  // Nobody ever is.
  describeExit: () => "",

  start(details) {
    const rink = new IceRink(details as BlackIceDetails);
    // Until somebody has joined, nobody knows whose keys these are.
    rink.guessOnlyFor(-1);
    let own = -1;
    return {
      move: rink.move,
      waitingPawns: rink.createPawns(),
      join(position) {
        own = position;
        rink.guessOnlyFor(position);
      },
      update: (news) => rink.learn(news as BlackIceDetails),
      readMeter: (moment) => readMeter(rink, moment),
      describePawn: (position, moment) => describePawn(rink, position, moment),
      tellNews: (moment, names) => tellNews(rink, moment, names),
      async loadScenery() {
        const { buildBlackIceScenery, fieldOfView } =
          await import("../../scene/black-ice/black-ice-scenery.ts");
        return { build: buildBlackIceScenery(rink, () => own), fieldOfView };
      },
      flatPicture: createFlatBlackIce(rink),
    };
  },
};

/** How many seconds are left to push, and which game it is. */
function readMeter(rink: IceRink, { step }: Moment) {
  const turn = rink.turns[rink.findTurn(step)];
  const left = Math.max(0, (turn?.ends ?? 0) - step) / stepsPerSecond;
  return {
    value: String(Math.ceil(left)),
    caption: `Durchgang ${rink.findGame(step) + 1} von ${rules.gameCount}`,
  };
}

function describePawn(
  rink: IceRink,
  position: number,
  { phase, seenStep }: Moment,
): string {
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") return "kalte Finger";
  const score = rink.scoreAt(seenStep)[position] ?? 0;
  const unit = score === 1 ? "Punkt" : "Punkte";
  if (phase === "RANKING" || rink.isCounted(seenStep))
    return `${score} ${unit}`;
  const leaders = findLeaders(rink, rink.blocksAt(seenStep), seenStep);
  const own = leaders.find(({ block }) => block.owner === position);
  return own ? `${score} + ${own.points} Punkte` : `${score} ${unit}`;
}

/** Who has just won a game, and that the last one is worth more. */
function tellNews(
  rink: IceRink,
  { phase, seenStep }: Moment,
  names: readonly string[],
): string {
  if (phase !== "PLAYING") return "";
  if (rink.isCounted(seenStep)) {
    const points = rink.pointsAt(rink.counts.at(-1) ?? seenStep);
    const most = Math.max(...points);
    const winner = names[points.indexOf(most)];
    return most > 0 ? `${winner} holt ${most} Punkte.` : "Alles abgesoffen.";
  }
  const isLast = rink.findGame(seenStep) === rules.gameCount - 1;
  const begin = rink.turns[(rules.gameCount - 1) * rules.turnsPerGame]?.begins;
  const isNews = begin !== undefined && seenStep < begin + newsSteps;
  return isLast && isNews ? "Letzter Durchgang, doppelte Punkte!" : "";
}

/** Long enough to read it. */
const newsSteps = 2 * stepsPerSecond;
