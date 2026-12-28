import {
  type ScrapMagnetDetails,
  scrapMagnet as rules,
  Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { KeyHelp, Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatScrapMagnet } from "./flat-picture.ts";
import { findShownStep } from "./shown-magnet.ts";

export const scrapMagnet: Minigame = {
  title: "Schrottmagnet",
  motto: "Schrott in die Presse, bevor der Magnet kommt",
  explanation:
    "Der Magnet schnappt sich nur, wer Metall trägt. Mit leeren Händen passiert dir nichts, aber so wird die Presse nie voll.",
  keys: [],
  verdicts: { winner: "Alter Schrott, neuer Glanz", others: "Schrottreif" },

  // Whoever is fished comes back.
  describeExit: () => "",

  start(details, figureCount) {
    const yard = new Scrapyard(details as ScrapMagnetDetails);
    // Until somebody has joined, nobody knows whose keys these are.
    yard.guessOnlyFor(-1);
    let own = -1;
    return {
      move: yard.move,
      waitingPawns: yard.createPawns(),
      // Two operators have a job each, so it depends on who reads it.
      get teams() {
        return createTeams(yard, figureCount, own);
      },
      join(position) {
        own = position;
        yard.guessOnlyFor(position);
      },
      update: (news) => yard.learn(news as ScrapMagnetDetails),
      readMeter: ({ step, seenStep }) => ({
        value: String(
          Math.ceil(Math.max(0, rules.gameSteps - step) / stepsPerSecond),
        ),
        caption: `Presse: ${countPressed(yard, seenStep)} von ${rules.target}`,
      }),
      describePawn: (position, moment) =>
        describePawn(yard, position, own, moment),
      tellNews: (moment, names) => tellNews(yard, moment, names),
      async loadScenery() {
        const { buildScrapMagnetScenery, fieldOfView } =
          await import("../../scene/scrap-magnet/scrap-magnet-scenery.ts");
        return {
          build: buildScrapMagnetScenery(yard, () => own),
          fieldOfView,
        };
      },
      flatPicture: createFlatScrapMagnet(yard),
    };
  },
};

/** The press never gets more than it needs. */
function countPressed(yard: Scrapyard, step: number): number {
  return Math.min(rules.target, yard.stateAt(step).pressed);
}

const sideKeys = "A, D oder ←, →";
const depthKeys = "W, S oder ↑, ↓";

function listOperatorKeys(yard: Scrapyard, own: number): KeyHelp[] {
  if (yard.operatorCount === 1) {
    return [
      { keys: "WASD oder Pfeile", meaning: "Magnet fahren" },
      { keys: "Leertaste", meaning: "Fallen lassen, genau über dem Schrott" },
    ];
  }
  const isFirst = own !== 1;
  return [
    {
      keys: isFirst ? sideKeys : depthKeys,
      meaning: isFirst
        ? "Du fährst längs. Vor und zurück macht dein Kumpel"
        : "Du fährst vor und zurück. Längs macht dein Kumpel",
    },
    { keys: "Leertaste", meaning: "Fallen lassen. Das darf jeder" },
  ];
}

function createTeams(
  yard: Scrapyard,
  figureCount: number,
  own: number,
): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const [, one, two, three] = rules.worth;
  return [
    {
      name: "Kran",
      task: "Fischt alle vom Platz, die Schrott tragen, bis die Zeit um ist.",
      keys: listOperatorKeys(yard, own),
      positions: everybody.filter((position) => yard.isOperator(position)),
    },
    {
      name: "Sammler",
      task: `Bringen Schrott in die Pressen links und rechts, bis es ${rules.target} Punkte sind.`,
      keys: [
        {
          keys: "WASD oder Pfeile",
          meaning: "Rennen. Schrott nimmst du im Vorbeigehen mit",
        },
        {
          keys: "Bis zu 3 Teile",
          meaning: `Bringen ${one}, ${two} oder ${three} Punkte, machen aber lahm`,
        },
      ],
      positions: everybody.filter((position) => !yard.isOperator(position)),
    },
  ];
}

function describePawn(
  yard: Scrapyard,
  position: number,
  own: number,
  moment: Moment,
): string {
  const { phase, pawns } = moment;
  const isOperator = yard.isOperator(position);
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") {
    return isOperator ? "ölt die Winde" : "krempelt hoch";
  }
  const step = findShownStep(position, own, moment);
  if (isOperator) {
    const count = yard.countCatches(step);
    return count === 0 ? "noch nix dran" : `${count} gefischt`;
  }
  const pawn = pawns[position];
  if (pawn && pawn.staggerSteps > 0) {
    return pawn.staggerSteps > rules.daze ? "am Haken" : "sieht Sterne";
  }
  const load = yard.stateAt(step).loads[position]?.length ?? 0;
  if (load === 0) return "leere Hände";
  return load === 1 ? "trägt ein Teil" : `trägt ${load} Teile`;
}

/** For so long, everybody talks about somebody who was fished. */
const newsSteps = 2 * stepsPerSecond;

function tellNews(
  yard: Scrapyard,
  { phase, seenStep, pawns }: Moment,
  names: readonly string[],
): string {
  if (phase !== "PLAYING") return "";
  const fished = [...pawns.keys()].filter((position) => {
    const latest = yard.findLatestCatch(position, seenStep);
    return latest !== undefined && seenStep - latest.step < newsSteps;
  });
  if (fished.length > 0) {
    const list = new Intl.ListFormat("de").format(
      fished.map((position) => names[position] ?? ""),
    );
    return fished.length === 1
      ? `${list} hängt am Magneten.`
      : `${list} hängen am Magneten.`;
  }
  const left = rules.target - countPressed(yard, seenStep);
  // What somebody can still bring with a single visit.
  if (left > Math.max(...rules.worth) || left === 0) return "";
  return left === 1 ? "Noch ein Punkt!" : `Noch ${left} Punkte!`;
}
