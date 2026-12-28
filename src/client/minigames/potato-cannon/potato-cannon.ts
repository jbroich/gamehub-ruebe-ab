import {
  potatoCannon as rules,
  type PotatoCannonDetails,
  Yard,
} from "../../../shared/minigames/potato-cannon.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { potatoCannonDemo } from "./demo.ts";
import { createFlatPotatoCannon } from "./flat-picture.ts";
import { createReporter, findGoal, findShownStep } from "./shown-yard.ts";

export const potatoCannon: Minigame = {
  title: "Kartoffelkanone",
  motto: "Von Deckung zu Deckung, sonst gibt’s Brei",
  goal: "Die einen stürmen die Mauer, die anderen schießen zurück",
  explanation:
    "Wer die Mauer berührt, tritt einen Stein raus. Wer getroffen wird, fängt von vorn an.",
  demo: potatoCannonDemo,
  keys: [],
  verdicts: { winner: "Alles richtig gemacht", others: "Zu Brei verarbeitet" },

  // Whoever is hit comes back.
  describeExit: () => "",

  start(details, figureCount) {
    const yard = new Yard(details as PotatoCannonDetails);
    // Until somebody has joined, nobody knows whose keys these are.
    yard.guessOnlyFor(-1);
    let own = -1;
    const teams = createTeams(yard, figureCount);
    return {
      move: yard.move,
      waitingPawns: yard.createPawns(),
      teams,
      join(position) {
        own = position;
        yard.guessOnlyFor(position);
      },
      update: (news) => yard.learn(news as PotatoCannonDetails),
      readMeter: (moment) => readMeter(yard, moment),
      describePawn: (position, moment) =>
        describePawn(yard, position, own, moment),
      // Whoever shoots has no number to reach, only the time.
      readScore: (position, { seenStep }) =>
        yard.isGunner(position)
          ? undefined
          : { value: yard.knocksUntil(seenStep).length, goal: rules.stones },
      findHappenings: createReporter(yard, () => own),
      findTarget: (position, moment) => findGoal(yard, position, moment),
      tellNews: (moment, names) => tellNews(yard, moment, names),
      async loadScenery() {
        const { buildPotatoCannonScenery, fieldOfView } =
          await import("../../scene/potato-cannon/potato-cannon-scenery.ts");
        return {
          build: buildPotatoCannonScenery(yard, () => own),
          fieldOfView,
        };
      },
      flatPicture: createFlatPotatoCannon(yard),
    };
  },
};

function createTeams(yard: Yard, figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  return [
    {
      name: "Kanone",
      task: "Hält die Mauer, bis die Zeit um ist.",
      keys: [
        { keys: "W, S oder ↑, ↓", meaning: "Rohr drehen" },
        { keys: "Leertaste", meaning: "Feuer!" },
      ],
      positions: everybody.filter((position) => yard.isGunner(position)),
    },
    {
      name: "Meute",
      task: `Rennt zur Mauer und tritt ${rules.stones} Steine raus.`,
      keys: [
        { keys: "WASD oder Pfeile", meaning: "Rennen" },
        { keys: "Leertaste", meaning: "Springen" },
      ],
      positions: everybody.filter((position) => !yard.isGunner(position)),
    },
  ];
}

function readMeter(yard: Yard, { step, seenStep }: Moment) {
  const left = Math.max(0, rules.gameSteps - step);
  const stones = rules.stones - yard.knocksUntil(seenStep).length;
  const seconds = Math.ceil(left / stepsPerSecond);
  return {
    value: String(seconds),
    caption:
      stones === 1 ? "Noch ein Stein" : `Noch ${Math.max(0, stones)} Steine`,
  };
}

/** For so long, a card says what just happened to somebody. */
const mashSteps = 2 * stepsPerSecond;

function describePawn(
  yard: Yard,
  position: number,
  own: number,
  moment: Moment,
): string {
  const { phase } = moment;
  const step = findShownStep(position, own, moment);
  const isGunner = yard.isGunner(position);
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") {
    return isGunner ? "lädt durch" : "scharrt schon";
  }
  if (isGunner) {
    const potatoes = yard.news.shots
      .filter((shot) => shot.position === position && shot.step <= step)
      .map((shot) => yard.launch(shot).id);
    const hits = yard.news.hits.filter(
      (hit) => hit.step <= step && potatoes.includes(hit.potato),
    );
    return countTo(hits.length, "Treffer", "Treffer");
  }
  const hit = yard.findLatestHit(position, step);
  if (hit && step - hit.step < mashSteps) return "voller Brei";
  const knocks = yard
    .knocksUntil(step)
    .filter((knock) => knock.position === position);
  return countTo(knocks.length, "Stein", "Steine");
}

function countTo(count: number, one: string, many: string): string {
  if (count === 0) return `kein ${one}`;
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

/** Whoever has knocked out a stone is the talk of the yard. */
function tellNews(
  yard: Yard,
  { phase, seenStep }: Moment,
  names: readonly string[],
): string {
  if (phase !== "PLAYING") return "";
  const knocks = yard.knocksUntil(seenStep);
  const latest = knocks.at(-1);
  if (!latest) return "";
  const left = rules.stones - knocks.length;
  const name = names[latest.position] ?? "";
  if (left === 1) return `${name} war dran. Noch ein Stein!`;
  // Counts up, so that the same name twice is still news.
  return `${name} tritt Stein ${knocks.length} raus.`;
}
