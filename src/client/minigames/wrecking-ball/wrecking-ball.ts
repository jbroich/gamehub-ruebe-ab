import {
  Ball,
  createWreckingBallPawns,
  findSwing,
  findFactor,
  wreckingBall as rules,
  type WreckingBallDetails,
} from "../../../shared/minigames/wrecking-ball.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { leanAside } from "./dodge.ts";
import { createFlatWreckingBall } from "./flat-picture.ts";
import { createWreckingBallSounds } from "./sounds.ts";

/** For so many steps, something is news. */
const newsSteps = 1.2 * stepsPerSecond;

export const wreckingBall: Minigame = {
  title: "Abrissbirne",
  motto: "Schubs die anderen vor die Birne",
  explanation:
    "Der Schatten zeigt, wo die Birne durchrauscht, und genau da landet die Lohntüte. Wer sie schnappt, kriegt einen Punkt. Wer jemanden vor die Birne schubst, zwei. Wer fliegt, zahlt einen. Am Ende zählt alles doppelt.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Rein, Lohn holen, raus" },
    { keys: "Umschalt oder J", meaning: "Schubsen, am besten vor die Birne" },
    { keys: "Leertaste", meaning: "Springen, dann geht ein Schubs ins Leere" },
  ],
  verdicts: { winner: "Nerven aus Stahl", others: "Hat Beulen" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return names.length === 1
      ? `DONG! ${list} fliegt.`
      : `DONG! ${list} fliegen.`;
  },

  start(details, figureCount) {
    const ball = new Ball(details as WreckingBallDetails);
    return {
      move: ball.move,
      waitingPawns: createWreckingBallPawns(figureCount),
      update(news) {
        ball.details = news as WreckingBallDetails;
      },
      adjust: (pawn, _, step) => leanAside(pawn, ball, step),
      readMeter({ step }) {
        const swing = ball.findShadow(step)?.swing ?? findSwing(step);
        const left = rules.swingCount - swing.number;
        const caption = left === 1 ? "Schwung" : "Schwünge";
        return {
          value: String(left),
          caption:
            findFactor(swing.number) > 1 ? `${caption}, doppelt` : caption,
        };
      },
      describePawn: (position, moment) => describePawn(ball, position, moment),
      tellNews: (moment, names) => tellNews(ball, moment, names),
      async loadScenery() {
        const { buildWreckingBallScenery, fieldOfView } =
          await import("../../scene/wrecking-ball/wrecking-ball-scenery.ts");
        return { build: buildWreckingBallScenery(ball), fieldOfView };
      },
      flatPicture: createFlatWreckingBall(ball),
      sounds: createWreckingBallSounds(ball),
    };
  },
};

function describePawn(
  { details: { points } }: Ball,
  position: number,
  { pawns }: Moment,
): string {
  const pawn = pawns[position];
  if (pawn && hasFallen(pawn)) return "fliegt";
  const count = points[position] ?? 0;
  return count === 1 ? "1 Punkt" : `${count} Punkte`;
}

function tellNews(
  { details: { lastHit, packet } }: Ball,
  { step }: Moment,
  names: readonly string[],
): string {
  const isNews = (at: number) => step >= at && step <= at + newsSteps;
  const nameOf = (position: number) => names[position] ?? "";
  if (lastHit && isNews(lastHit.step)) {
    const { position, by } = lastHit;
    if (by === undefined) return wreckingBall.describeExit([nameOf(position)]);
    const factor = findFactor(findSwing(lastHit.step).number);
    const gain = rules.shoveWorth * factor;
    return `DONG! ${nameOf(by)} schubst ${nameOf(position)} vor die Birne: +${gain}`;
  }
  if (!packet?.taken || !isNews(packet.taken.step)) return "";
  const gain = rules.packetWorth * findFactor(packet.swing);
  return `${nameOf(packet.taken.by)} schnappt die Lohntüte: +${gain}`;
}
