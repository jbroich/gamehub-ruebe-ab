import {
  guessInput,
  type ScrapMagnetDetails,
  scrapMagnet as rules,
  Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { KeyHelp, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { scrapMagnetDemo } from "./demo.ts";
import { createFlatScrapMagnet } from "./flat-picture.ts";
import {
  countCubes,
  createReporter,
  findGoal,
  isPulledAt,
} from "./shown-yard.ts";
import { createScrapMagnetSounds } from "./sounds.ts";

export const scrapMagnet: Minigame = {
  title: "Schrottmagnet",
  motto: "Drei Teile in die Presse, das gibt einen Würfel",
  goal: "Die einen pressen Würfel, der Kran klaut den Schrott",
  explanation:
    "Der Magnet zieht jeden an, der Metall trägt. Je mehr, desto schlimmer.",
  demo: scrapMagnetDemo,
  keys: [],
  verdicts: { winner: "Alter Schrott, neuer Glanz", others: "Schrottreif" },

  // Whoever sticks to the magnet falls down again.
  describeExit: () => "",

  start(details, figureCount) {
    const yard = new Scrapyard(details as ScrapMagnetDetails);
    // Until somebody has joined, nobody knows whose keys these are.
    yard.guessOnlyFor(-1);
    let own = -1;
    const readOwn = () => own;
    return {
      move: yard.move,
      guessInput,
      waitingPawns: yard.createPawns(),
      teams: createTeams(yard, figureCount),
      join(position) {
        own = position;
        yard.guessOnlyFor(position);
      },
      update: (news) => yard.learn(news as ScrapMagnetDetails),
      readMeter: ({ step }) => ({
        value: String(
          Math.ceil(Math.max(0, rules.gameSteps - step) / stepsPerSecond),
        ),
        caption: "Sekunden",
      }),
      readScore: (position, moment) =>
        yard.isOperator(position)
          ? undefined
          : { value: countCubes(yard, own, moment), goal: yard.plan.target },
      findHappenings: createReporter(yard, readOwn),
      findTarget: (position, moment) => findGoal(yard, position, moment),
      describePawn: (position, moment) => describePawn(yard, position, moment),
      describeTag(position, { step }) {
        const count = yard.stateAt(step).loads[position]?.length ?? 0;
        return count > 0 ? `${count}/${rules.fullLoad}` : "";
      },
      tellNews: (moment) => tellNews(yard, own, moment),
      async loadScenery() {
        const { buildScrapMagnetScenery, fieldOfView } =
          await import("../../scene/scrap-magnet/scrap-magnet-scenery.ts");
        return { build: buildScrapMagnetScenery(yard), fieldOfView };
      },
      flatPicture: createFlatScrapMagnet(yard),
      sounds: createScrapMagnetSounds(yard),
    };
  },
};

const flying: KeyHelp = { keys: "WASD oder Pfeile", meaning: "Magnet fliegen" };
const switching: KeyHelp = {
  keys: "Leertaste halten",
  meaning: "Strom an",
};

function createTeams(yard: Scrapyard, figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const isShared = yard.operatorCount === 2;
  return [
    {
      name: "Kran",
      task: "Zieht die Sammler hoch, bis die Zeit um ist.",
      keys: isShared ? [] : [flying, switching],
      positions: everybody.filter((position) => yard.isOperator(position)),
      ...(isShared && {
        jobs: [
          {
            name: "Fahren",
            task: "Flieg über jemanden, der Schrott trägt.",
            keys: [flying],
            positions: [0],
          },
          {
            name: "Strom",
            task: "Schalt ein, sobald jemand darunter ist.",
            keys: [switching],
            positions: [1],
          },
        ],
      }),
    },
    {
      name: "Sammler",
      task: `Pressen ${yard.plan.target} Würfel, bevor die Zeit um ist.`,
      keys: [
        {
          keys: "WASD oder Pfeile",
          meaning: "Rennen",
        },
      ],
      positions: everybody.filter((position) => !yard.isOperator(position)),
    },
  ];
}

function describePawn(
  yard: Scrapyard,
  position: number,
  moment: Moment,
): string {
  const { phase, pawns, step } = moment;
  const isOperator = yard.isOperator(position);
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") {
    return isOperator ? "ölt die Winde" : "krempelt hoch";
  }
  if (isOperator) {
    if (!yard.hasSwitch(position)) return "fliegt";
    const { battery, isDrained, onSteps } = yard.findMagnet(pawns);
    if (isDrained) return "Akku leer!";
    return onSteps > 0 ? "Strom an!" : `Akku ${Math.round(battery * 10)}0 %`;
  }
  const pawn = pawns[position];
  if (pawn?.ride) return "klebt fest";
  if (pawn && pawn.staggerSteps > 0) return "sieht Sterne";
  if (isPulledAt(yard, position, moment)) return "wird gezogen";
  const count = yard.stateAt(step).loads[position]?.length ?? 0;
  return count === 0 ? "leere Hände" : `${count} von ${rules.fullLoad} Teilen`;
}

function tellNews(yard: Scrapyard, own: number, moment: Moment): string {
  if (moment.phase !== "PLAYING") return "";
  const left = yard.plan.target - countCubes(yard, own, moment);
  if (left > 3 || left === 0) return "";
  return left === 1 ? "Noch ein Würfel!" : `Noch ${left} Würfel!`;
}
