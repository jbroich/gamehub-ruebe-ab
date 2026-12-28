import { findStrain } from "../../../shared/minigames/barrel-stack.ts";
import {
  Course,
  createDuelists,
  moveHand,
  wobblyStack as rules,
  type WobblyStackDetails,
} from "../../../shared/minigames/wobbly-stack.ts";
import { idle, stepsPerSecond } from "../../../shared/movement.ts";
import type { Meter, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatWobblyStack } from "./flat-picture.ts";
import { createWobblyStackSounds } from "./sounds.ts";
import { scary } from "./stack-view.ts";

export const wobblyStack: Minigame = {
  title: "Wackelstapel",
  motto: "Zieht abwechselnd ein Fass raus",
  explanation:
    "Bei wem der Stapel fällt, der verliert. Wer trödelt, zieht irgendeins.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Fass aussuchen" },
    { keys: "Leertaste", meaning: "Ziehen, am besten wenn er wegschwankt" },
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
      flatPicture: createFlatWobblyStack(course),
      sounds: createWobblyStackSounds(course),
    };
  },
};

/** The time that is left for this turn. */
function readMeter(course: Course, { step }: Moment): Meter {
  const { phase, since } = course.at(Math.floor(step));
  const passed = phase === "CHOOSING" ? step - since : rules.turnSteps;
  const seconds = Math.max(0, rules.turnSteps - passed) / stepsPerSecond;
  switch (phase) {
    case "CHOOSING":
      return {
        value: seconds.toFixed(1).replace(".", ","),
        caption: "Sekunden",
      };
    case "FALLEN":
      return { value: "Rums!", caption: "Das war’s" };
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
  return situation.phase === "CHOOSING" ? `${names[turn]} ist dran.` : "";
}
