import { findStrain } from "../../../shared/minigames/barrel-stack.ts";
import { isDecisive } from "../../../shared/minigames/duel.ts";
import {
  Course,
  createDuelists,
  moveHand,
  sideOf,
  type WobblyStackDetails,
  wobblyStack as rules,
} from "../../../shared/minigames/wobbly-stack.ts";
import { idle } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { wobblyStackDemo } from "./demo.ts";
import { createFlatWobblyStack } from "./flat-picture.ts";
import { createWobblyStackSounds } from "./sounds.ts";
import { scary } from "./stack-view.ts";
import { createWobblyStackNews, describeCollapse } from "./news.ts";
import { createWobblyStackOverlay } from "./WobblyStackOverlay.tsx";

export const wobblyStack: Minigame = {
  title: "Wackelstapel",
  motto: "Zieht abwechselnd ein Fass raus",
  goal: "Lass zwei Stapel bei der Konkurrenz fallen",
  explanation:
    "Grün hält, Rot kippt. Wer trödelt, zieht das Fass, auf das er zeigt.",
  demo: wobblyStackDemo,
  keys: [
    {
      keys: "WASD oder Pfeile",
      meaning: "Fass aussuchen",
      isStraight: true,
    },
    { keys: "Leertaste", meaning: "Fass ziehen" },
  ],
  verdicts: { winner: "Ruhige Hand", others: "Rührei" },
  // Nobody is out before it is over.
  describeExit: () => "",

  start(details) {
    const course = new Course(details as WobblyStackDetails);
    return {
      move: (pawns, inputs, step) =>
        pawns.map((pawn, position) =>
          moveHand(course, position, pawn, inputs[position] ?? idle, step),
        ),
      waitingPawns: createDuelists(),
      update: (news) => course.learn((news as WobblyStackDetails).pulls),
      readMeter: ({ step }) => ({
        value: course.at(Math.floor(step)).score.join(":"),
        caption: `${rules.pointsToWin} Punkte gewinnen`,
      }),
      readScore: (position, { step }) => ({
        value: course.at(Math.floor(step)).score[position === 0 ? 0 : 1],
        goal: rules.pointsToWin,
      }),
      readBreak: ({ phase, step }, names) =>
        phase === "PLAYING" ? describeCollapse(course, step, names) : undefined,
      isDecisive: ({ step }) =>
        isDecisive(course.at(Math.floor(step)).score, rules.pointsToWin),
      describePawn: (position, moment) =>
        describePawn(course, position, moment),
      tellNews: (moment, names) => tellNews(course, moment, names),
      async loadScenery() {
        const { buildWobblyStackScenery, fieldOfView } =
          await import("../../scene/wobbly-stack/wobbly-stack-scenery.ts");
        return { build: buildWobblyStackScenery(course), fieldOfView };
      },
      // Nobody has to look for whose turn it is.
      describeTag(position, { phase, seenStep }) {
        const situation = course.at(Math.floor(seenStep));
        const isOnTurn =
          situation.phase === "CHOOSING" && situation.turn === position;
        return phase === "PLAYING" && isOnTurn ? "Zieh!" : "";
      },
      findHappenings: createWobblyStackNews(course),
      Overlay: createWobblyStackOverlay(course),
      flatPicture: createFlatWobblyStack(course),
      sounds: createWobblyStackSounds(course),
    };
  },
};

function describePawn(
  course: Course,
  position: number,
  { phase, seenStep }: Moment,
): string {
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") return "hat Zeit";
  const situation = course.at(Math.floor(seenStep));
  const { turn, pulled, stack } = situation;
  if (situation.phase === "FALLEN") {
    // It often comes down on the side of whoever has the point.
    const isHit = situation.collapse?.side === sideOf(position);
    if (pulled?.by === position) return isHit ? "ist voll Ei" : "ist schuld";
    return isHit ? "trotzdem voll Ei" : "ist fein raus";
  }
  const isScary = findStrain(stack) > scary;
  if (situation.phase === "REFILLING") {
    return situation.pullCount === 0 ? "macht sich bereit" : "atmet auf";
  }
  if (turn !== position) return isScary ? "grinst" : "schaut zu";
  if (situation.phase === "CHOOSING") return isScary ? "schwitzt" : "ist dran";
  return situation.phase === "PULLING" ? "zieht" : "hofft";
}

/** Who has the turn. */
function tellNews(
  course: Course,
  { phase, seenStep }: Moment,
  names: readonly string[],
): string {
  if (phase !== "PLAYING") return "";
  const situation = course.at(Math.floor(seenStep));
  const { turn, pullCount } = situation;
  const isRefilled = situation.phase === "REFILLING" && pullCount > 0;
  if (isRefilled) return "Nichts geht mehr. Nachschub!";
  return situation.phase === "CHOOSING" ? `${names[turn]} ist dran.` : "";
}
