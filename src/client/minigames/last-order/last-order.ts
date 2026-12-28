import {
  bellStep,
  createLastOrderPawns,
  hasServedLast,
  lastOrder as rules,
  type LastOrderDetails,
  lastStep,
  moveCooks,
} from "../../../shared/minigames/last-order.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatLastOrder } from "./flat-picture.ts";
import { createLastOrderSounds } from "./sounds.ts";

/** So long, everybody hears about the bell. */
const newsSteps = 3 * stepsPerSecond;

export const lastOrder: Minigame = {
  title: "Letzte Bestellung",
  motto: "Lies den Zettel. Auch den der anderen",
  explanation: `Was grau ist, fehlt noch. Bring alles zur Klingel. Wenn es läutet, kriegen alle denselben Zettel, und der bringt ${rules.lastPoints.join(", ")} Punkte.`,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Zutaten greifen, einfach hinlaufen" },
    { keys: "Umschalt oder J", meaning: "Schubsen und klauen, was dir fehlt" },
    { keys: "Leertaste", meaning: "Springen, dann geht ein Schubs ins Leere" },
  ],
  verdicts: { winner: "Küchenchef", others: "Tellerwäscher" },

  // Nobody leaves the kitchen before it closes.
  describeExit: () => "",

  start(first, figureCount) {
    let details = first as LastOrderDetails;
    const read = () => details;
    return {
      move: moveCooks,
      waitingPawns: createLastOrderPawns(figureCount),
      update(news) {
        details = news as LastOrderDetails;
      },
      readMeter: ({ step }) => readMeter(step),
      describePawn: (position, moment) =>
        describePawn(position, moment, details),
      tellNews({ step, phase }) {
        if (phase === "RANKING" || !details.isLast) return "";
        return step - bellStep < newsSteps
          ? "Letzte Bestellung! Alle wollen dasselbe"
          : "";
      },
      async loadScenery() {
        const { buildLastOrderScenery, fieldOfView } =
          await import("../../scene/last-order/last-order-scenery.ts");
        return { build: buildLastOrderScenery(read), fieldOfView };
      },
      flatPicture: createFlatLastOrder(read),
      sounds: createLastOrderSounds(read),
    };
  },
};

function readMeter(step: number) {
  const isEarly = step < bellStep;
  const left = Math.max(0, (isEarly ? bellStep : lastStep) - step);
  return {
    value: formatTime(Math.ceil(left / stepsPerSecond)),
    caption: isEarly ? "bis es läutet" : "Küche schließt",
  };
}

function countPoints(points: number): string {
  return points === 1 ? "1 Punkt" : `${points} Punkte`;
}

/** The slip above the head says everything else. */
function describePawn(
  position: number,
  { phase }: Moment,
  details: LastOrderDetails,
): string {
  if (phase === "EXPLAINING") return "bindet Schürze";
  const points = countPoints(details.points[position] ?? 0);
  const isDone = phase === "PLAYING" && hasServedLast(details, position);
  return isDone ? `${points}, satt` : points;
}
