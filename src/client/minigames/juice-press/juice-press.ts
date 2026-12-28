import {
  countPlates,
  countPresses,
  createJuicePressMove,
  createJuicePressPawns,
  findGoal,
  findHoles,
  findPressBelow,
  findWayToHole,
  isOperator,
  juicePress as rules,
  type JuicePressDetails,
  readPress,
} from "../../../shared/minigames/juice-press.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatJuicePress } from "./flat-picture.ts";
import { createJuicePressSounds } from "./sounds.ts";

export const juicePress: Minigame = {
  title: "Saftpresse",
  motto: "Einer lässt die Pressen fallen, die anderen suchen die Lücke",
  explanation:
    "Nur unter den Löchern ist es sicher, und in jedes passen höchstens zwei. Wer danebensteht, wird Saft und muss sich erst wieder aufrappeln.",
  keys: [],
  verdicts: { winner: "Trocken geblieben", others: "Ausgepresst" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, count) {
    let known = details as JuicePressDetails;
    const figureCount = known.figureCount ?? count;
    const goal = findGoal(figureCount);
    const pressCount = countPresses(figureCount);
    const plateCount = countPlates(figureCount);
    const positions = Array.from({ length: figureCount }, (_, at) => at);
    const teams: Team[] = [
      {
        name: "Pressmeister",
        task: `Presst ${goal} Portionen Saft heraus.`,
        keys: [
          { keys: "WASD oder Pfeile", meaning: "Löcher verschieben" },
          {
            keys: "Leertaste",
            meaning: `Fallen lassen. Du hast ${plateCount} Platten`,
          },
        ],
        positions: positions.slice(0, pressCount),
      },
      {
        name: "Fallobst",
        task: "Bleibt ganz, bis alle Platten weg sind.",
        keys: [
          { keys: "WASD oder Pfeile", meaning: "Unter ein Loch rennen" },
          { keys: "Umschalt oder J", meaning: "Schubsen. Platz ist knapp" },
        ],
        positions: positions.slice(pressCount),
      },
    ];
    const move = createJuicePressMove(figureCount, () => known.plates);
    return {
      move,
      waitingPawns: createJuicePressPawns(figureCount),
      teams,
      update(news) {
        known = news as JuicePressDetails;
      },
      readMeter: ({ pawns }) => ({
        value: `${known.juice} von ${goal}`,
        caption: `Saft, noch ${countPlatesLeft(pawns, figureCount)} Platten`,
      }),
      describePawn: (position, moment) => describePawn(known, position, moment),
      tellNews: ({ seenStep }, names) => tellNews(known, seenStep, names),
      async loadScenery() {
        const { buildJuicePressScenery, fieldOfView } =
          await import("../../scene/juice-press/juice-press-scenery.ts");
        return { build: buildJuicePressScenery(() => known), fieldOfView };
      },
      flatPicture: createFlatJuicePress(() => known),
      sounds: createJuicePressSounds(() => known),
    };
  },
};

export function countPlatesLeft(
  pawns: readonly Pawn[],
  figureCount: number,
): number {
  return pawns
    .slice(0, countPresses(figureCount))
    .map((pawn) => countPlates(figureCount) - readPress(pawn).plate)
    .reduce((sum, left) => sum + Math.max(0, left), 0);
}

function describePawn(
  { figureCount, plates, squashedAt }: JuicePressDetails,
  position: number,
  { phase, pawns, seenStep, winners }: Moment,
): string {
  const hasPress = isOperator(position, figureCount);
  if (phase === "RANKING") {
    if (winners.includes(position)) return hasPress ? "trinkt aus" : "knackig";
    return hasPress ? "sitzt trocken" : "mit Fruchtfleisch";
  }
  const pawn = pawns[position];
  if (!pawn) return "";
  if (hasPress) {
    if (phase !== "PLAYING") return "ölt die Hebel";
    const { phase: state, plate } = readPress(pawn);
    if (plate >= countPlates(figureCount)) return "alles verpresst";
    return state === "FALLING" || state === "DOWN" ? "presst" : "zielt";
  }
  if (phase !== "PLAYING") return "schwitzt";
  const age = seenStep - (squashedAt[position] ?? -Infinity);
  if (age >= 0 && age < rules.flatSteps) return "ist Saft";
  const press = findPressBelow(pawn.x, figureCount);
  const way = findWayToHole(pawn, findHoles(pawns, plates, press));
  return way <= rules.safeRadius ? "steht gut" : "sucht ein Loch";
}

/** For so long, everybody may laugh about it. */
const freshSteps = 1.2 * stepsPerSecond;

export function tellNews(
  { news }: JuicePressDetails,
  seenStep: number,
  names: readonly string[],
): string {
  const isFresh = ({ step }: { step: number }) =>
    step <= seenStep && seenStep - step < freshSteps;
  const hit = [
    ...new Set(news.filter(isFresh).map(({ position }) => position)),
  ].map((position) => names[position] ?? "");
  const last = hit.pop();
  if (last === undefined) return "";
  if (hit.length === 0) return `${last} ist jetzt flüssig.`;
  return `${hit.join(", ")} und ${last} sind jetzt flüssig!`;
}
