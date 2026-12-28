import { findStrain } from "../../../shared/minigames/barrel-stack.ts";
import {
  Course,
  createDuelists,
  findTurnSteps,
  moveHand,
  type WobblyStackDetails,
} from "../../../shared/minigames/wobbly-stack.ts";
import { idle, stepsPerSecond } from "../../../shared/movement.ts";
import type { Meter, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { wobblyStackDemo } from "./demo.ts";
import { createFlatWobblyStack } from "./flat-picture.ts";
import { createWobblyStackSounds } from "./sounds.ts";
import { scary } from "./stack-view.ts";
import { createWobblyStackNews } from "./news.ts";
import { createWobblyStackOverlay } from "./WobblyStackOverlay.tsx";

export const wobblyStack: Minigame = {
  title: "Wackelstapel",
  motto: "Zieht abwechselnd ein Fass raus",
  goal: "Bei wem der Stapel fällt, der verliert",
  explanation:
    "Grün hält, Rot kippt. Wer trödelt, zieht das Fass, auf das er zeigt.",
  demo: wobblyStackDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Fass aussuchen" },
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
      readMeter: (moment) => readMeter(course, moment),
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

/** The time that is left for this turn. */
function readMeter(course: Course, { step }: Moment): Meter {
  const situation = course.at(Math.floor(step));
  const { phase, since } = situation;
  const passed = phase === "CHOOSING" ? step - since : 0;
  const seconds =
    Math.max(0, findTurnSteps(situation) - passed) / stepsPerSecond;
  switch (phase) {
    case "CHOOSING":
      return {
        value: seconds.toFixed(1).replace(".", ","),
        caption: "Sekunden",
      };
    case "FALLEN":
      return { value: "Rums!", caption: "Das war’s" };
    case "REFILLING":
      return { value: "…", caption: "Nachschub" };
    default:
      return { value: "…", caption: "Luft anhalten" };
  }
}

function describePawn(
  course: Course,
  position: number,
  { phase, seenStep }: Moment,
): string {
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") return "hat Zeit";
  const situation = course.at(Math.floor(seenStep));
  const { turn, pulled, stack } = situation;
  if (situation.phase === "FALLEN") {
    return pulled?.by === position ? "ist voll Ei" : "ist fein raus";
  }
  const isScary = findStrain(stack) > scary;
  if (situation.phase === "REFILLING") return "atmet auf";
  if (turn !== position) return isScary ? "grinst" : "schaut zu";
  if (situation.phase === "CHOOSING") return isScary ? "schwitzt" : "ist dran";
  return situation.phase === "PULLING" ? "zieht" : "hofft";
}

/** Who has the turn, and in the end, whose fault it was. */
function tellNews(
  course: Course,
  { phase, seenStep }: Moment,
  names: readonly string[],
): string {
  if (phase !== "PLAYING") return "";
  const situation = course.at(Math.floor(seenStep));
  const { turn, pulled } = situation;
  if (situation.phase === "FALLEN") return `${names[pulled?.by ?? 0]} war’s.`;
  if (situation.phase === "REFILLING") return "Nichts geht mehr. Nachschub!";
  return situation.phase === "CHOOSING" ? `${names[turn]} ist dran.` : "";
}
