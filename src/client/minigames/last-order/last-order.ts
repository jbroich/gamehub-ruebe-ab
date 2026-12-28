import {
  bellStep,
  createCookMovement,
  createLastOrderPawns,
  type LastOrderDetails,
  lastStep,
  listMissing,
  planKitchen,
} from "../../../shared/minigames/last-order.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { lastOrderDemo } from "./demo.ts";
import { createFlatLastOrder } from "./flat-picture.ts";
import { createHappeningFinder } from "./happenings.ts";
import { createLastOrderSounds } from "./sounds.ts";
import { ingredientNames } from "./words.ts";

/** So long, everybody hears about the bell. */
const newsSteps = 3 * stepsPerSecond;

export const lastOrder: Minigame = {
  title: "Letzte Bestellung",
  motto: "Hol, was auf deinem Tresen fehlt",
  goal: "Wer die meisten Bestellungen fertig macht, gewinnt",
  demo: lastOrderDemo,
  explanation:
    "Fehlt dir was, nimm es vom Tresen nebenan. In den letzten zehn Sekunden zählt jede Bestellung doppelt.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Holen und abliefern" },
    { keys: "Umschalt oder J", meaning: "Schubsen, dann fällt was" },
  ],
  verdicts: { winner: "Küchenchef", others: "Tellerwäscher" },

  // Nobody leaves the kitchen before it closes.
  describeExit: () => "",

  start(first, figureCount) {
    let details = first as LastOrderDetails;
    const read = () => details;
    return {
      move: createCookMovement(figureCount),
      waitingPawns: createLastOrderPawns(figureCount),
      update(news) {
        details = news as LastOrderDetails;
      },
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, lastStep - step) / stepsPerSecond),
        ),
        caption: step >= bellStep ? "zählt doppelt" : "Küche schließt",
      }),
      describePawn: (position, moment) =>
        describePawn(position, moment, details),
      readScore: (position) => ({ value: details.points[position] ?? 0 }),
      findHappenings: createHappeningFinder(read),
      findTarget: (own, moment) => findTarget(own, moment, details),
      tellNews({ step, phase }) {
        const since = step - bellStep;
        if (phase !== "PLAYING" || since < 0 || since > newsSteps) return "";
        return "Letzte Bestellung! Ab jetzt zählt es doppelt";
      },
      async loadScenery() {
        const { buildLastOrderScenery, fieldOfView } =
          await import("../../scene/last-order/last-order-scenery.ts");
        return { build: buildLastOrderScenery(read), fieldOfView };
      },
      flatPicture: createFlatLastOrder(read, figureCount),
      sounds: createLastOrderSounds(read, figureCount),
    };
  },
};

/** What is missing, in case somebody cannot see their counter right now. */
function describePawn(
  position: number,
  { phase }: Moment,
  details: LastOrderDetails,
): string {
  if (phase === "EXPLAINING") return "bindet Schürze";
  if (phase === "RANKING") return "macht Feierabend";
  const missing = listMissing(details, position);
  return missing.map((kind) => ingredientNames[kind]).join(", ");
}

/** With something in the hands to the own counter, otherwise to a crate. */
function findTarget(
  own: number,
  { pawns }: Moment,
  details: LastOrderDetails,
): ScenePlace | undefined {
  const { crates, counters } = planKitchen(details.figureCount);
  const pawn = pawns[own];
  const counter = counters[own];
  if (!pawn || !counter) return undefined;
  if ((details.carried[own] ?? null) !== null) return [counter.x, 0, counter.z];
  const [closest] = listMissing(details, own)
    .flatMap((kind) => crates[kind] ?? [])
    .map(({ x, z }) => ({ x, z, way: Math.hypot(x - pawn.x, z - pawn.z) }))
    .toSorted((one, other) => one.way - other.way);
  return closest && [closest.x, 0, closest.z];
}
