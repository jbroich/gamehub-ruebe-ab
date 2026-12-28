import {
  arrangeAtPresses,
  countPlates,
  countPresses,
  createJuicePressMove,
  createJuicePressPawns,
  findGoal,
  findHoles,
  findPressBelow,
  findPressX,
  findWayToHole,
  guessInput,
  isOperator,
  juicePress as rules,
  type JuicePressDetails,
  readFlatSteps,
  readPress,
} from "../../../shared/minigames/juice-press.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Happening, Minigame, ScenePlace, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { juicePressDemo } from "./demo.ts";
import { createFlatJuicePress } from "./flat-picture.ts";
import { createJuicePressSounds } from "./sounds.ts";

export const juicePress: Minigame = {
  title: "Saftpresse",
  motto: "Einer lässt die Pressen fallen, die anderen suchen die Lücke",
  goal: "Wer im Licht steht, überlebt. Wer nicht, wird Saft.",
  demo: juicePressDemo,
  explanation:
    "Der Pressmeister schiebt die Lichter herum und lässt die Platte fallen. Ist das Glas voll, gewinnt er.",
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
        task: `Presst ${goal} Portionen Saft heraus, mit je ${plateCount} Platten.`,
        keys: [
          { keys: "WASD oder Pfeile", meaning: "Lichter verschieben" },
          {
            keys: "Leertaste",
            meaning: "Platte fallen lassen",
          },
        ],
        positions: positions.slice(0, pressCount),
      },
      {
        name: "Fallobst",
        task: "Bleibt ganz, bis alle Platten weg sind.",
        keys: [
          { keys: "WASD oder Pfeile", meaning: "Ins Licht rennen" },
          { keys: "Umschalt oder J", meaning: "Schubsen. Platz ist knapp" },
        ],
        positions: positions.slice(pressCount),
      },
    ];
    const allPlates = plateCount * pressCount;
    const move = createJuicePressMove(figureCount, () => known.plates);
    return {
      move,
      guessInput,
      arrange: (pawns) => arrangeAtPresses(pawns, known.plates),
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
      readScore: (position, { pawns }) =>
        isOperator(position, figureCount)
          ? { value: known.juice, goal }
          : {
              value: allPlates - countPlatesLeft(pawns, figureCount),
              goal: allPlates,
            },
      findHappenings: (moment, before) =>
        findHappenings(moment, before, figureCount),
      findTarget: (own, moment) => findTarget(own, moment, known),
      tellNews: ({ pawns }, names) => tellNews(pawns, names),
      async loadScenery() {
        const { buildJuicePressScenery, fieldOfView } =
          await import("../../scene/juice-press/juice-press-scenery.ts");
        return { build: buildJuicePressScenery(() => known), fieldOfView };
      },
      flatPicture: createFlatJuicePress(() => known),
      sounds: createJuicePressSounds(),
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
  { figureCount, plates }: JuicePressDetails,
  position: number,
  { phase, pawns, winners }: Moment,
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
  if (readFlatSteps(pawn) > 0) return "ist Saft";
  const press = findPressBelow(pawn.x, figureCount);
  const way = findWayToHole(pawn, findHoles(pawns, plates, press));
  return way <= rules.safeRadius ? "steht im Licht" : "steht im Dunkeln";
}

/** Who has just become juice, and that a plate is about to come down. */
function findHappenings(
  { pawns }: Moment,
  { pawns: before }: Moment,
  figureCount: number,
): Happening[] {
  return pawns.flatMap((pawn, position): Happening[] => {
    const old = before[position];
    if (!old) return [];
    if (!isOperator(position, figureCount)) {
      const isHit = readFlatSteps(pawn) > 0 && readFlatSteps(old) === 0;
      return isHit ? [{ kind: "HIT", position, text: "Platsch!" }] : [];
    }
    const isFalling = readPress(pawn).phase === "FALLING";
    if (!isFalling || readPress(old).phase === "FALLING") return [];
    const x = findPressX(position, figureCount);
    return [{ kind: "WARN", at: [x, 3, rules.halfDepth], text: "Ins Licht!" }];
  });
}

/** The closest light, as long as nobody stands in it anyway. */
function findTarget(
  own: number,
  { pawns }: Moment,
  { figureCount, plates }: JuicePressDetails,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn || isOperator(own, figureCount)) return undefined;
  const press = findPressBelow(pawn.x, figureCount);
  const holes = findHoles(pawns, plates, press).toSorted(
    (one, other) => findWayToHole(pawn, [one]) - findWayToHole(pawn, [other]),
  );
  const [hole] = holes;
  if (!hole || findWayToHole(pawn, [hole]) <= rules.safeRadius)
    return undefined;
  return [hole.x, 0, hole.z];
}

export function tellNews(
  pawns: readonly Pawn[],
  names: readonly string[],
): string {
  const hit = names.filter((_, position) => {
    const pawn = pawns[position];
    return pawn !== undefined && readFlatSteps(pawn) > 0;
  });
  const last = hit.pop();
  if (last === undefined) return "";
  if (hit.length === 0) return `${last} ist jetzt flüssig.`;
  return `${hit.join(", ")} und ${last} sind jetzt flüssig!`;
}
