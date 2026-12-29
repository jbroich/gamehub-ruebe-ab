import { findDistance } from "../../../shared/minigames/circle.ts";
import {
  createHotPotatoPawns,
  findPass,
  findPotatoOf,
  hasBurst,
  hotPotato as rules,
  type HotPotatoDetails,
  type Pass,
  PotatoYard,
} from "../../../shared/minigames/hot-potato.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { hotPotatoDemo } from "./demo.ts";
import { createFlatHotPotato } from "./flat-picture.ts";
import { findAddressee } from "./flight.ts";
import { createHotPotatoSounds } from "./sounds.ts";

/** For so many steps, something is news. */
const newsSteps = 1.4 * stepsPerSecond;

export const hotPotato: Minigame = {
  title: "Heiße Knolle",
  motto: "Loswerden, bevor sie platzt",
  goal: "Wer am Ende am kältesten ist, gewinnt.",
  explanation:
    "Berühren oder schubsen, schon hat sie wer anders. Halten macht heiß, Platzen richtig heiß.",
  demo: hotPotatoDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen" },
    { keys: "Umschalt oder J", meaning: "Andrehen" },
  ],
  verdicts: { winner: "Eiskalt", others: "Ist angebrannt" },

  describeExit(names) {
    return `${new Intl.ListFormat("de").format(names)}: Püree.`;
  },

  start(details, figureCount) {
    const yard = new PotatoYard(details as HotPotatoDetails);
    const reporter = new Reporter(yard);
    return {
      move: yard.move,
      waitingPawns: createHotPotatoPawns(figureCount),
      update(news) {
        yard.details = news as HotPotatoDetails;
      },
      readMeter() {
        const left = rules.batchCount - yard.details.batch;
        return {
          value: String(left),
          caption: left === 1 ? "Letzte Runde" : "Runden",
        };
      },
      describePawn: (position, moment) =>
        describePawn(yard.details, position, moment),
      readScore(position) {
        const value = yard.details.heat[position] ?? 0;
        return { value, text: `${value}°`, isLowBest: true };
      },
      findHappenings: (moment, before) =>
        reporter.findHappenings(moment, before),
      findTarget: (own, moment) => findPrey(yard.details, own, moment),
      tellNews: (moment, names) => tellNews(yard.details, moment, names),
      async loadScenery() {
        const { buildHotPotatoScenery, fieldOfView } =
          await import("../../scene/hot-potato/hot-potato-scenery.ts");
        return { build: buildHotPotatoScenery(yard), fieldOfView };
      },
      flatPicture: createFlatHotPotato(yard),
      sounds: createHotPotatoSounds(yard),
    };
  },
};

function describePawn(
  details: HotPotatoDetails,
  position: number,
  { seenStep }: Moment,
): string {
  if (findPotatoOf(details, position, seenStep)) return "hat die Knolle!";
  const isNext = details.potatoes.some(
    (potato) => findAddressee(potato, seenStep) === position,
  );
  if (isNext) return "kriegt sie gleich";
  const isMashed = details.potatoes.some(
    ({ burst }) =>
      burst?.position === position &&
      seenStep >= burst.step &&
      seenStep < burst.step + 2 * newsSteps,
  );
  return isMashed ? "ist Püree" : "";
}

/** Whoever has it wants to know where the others are. */
function findPrey(
  details: HotPotatoDetails,
  own: number,
  { pawns, seenStep }: Moment,
): ScenePlace | undefined {
  const me = pawns[own];
  if (!me || !findPotatoOf(details, own, seenStep)) return undefined;
  const [closest] = pawns
    .filter(
      (_, position) =>
        position !== own && !findPotatoOf(details, position, seenStep),
    )
    .toSorted((one, other) => findDistance(one, me) - findDistance(other, me));
  return closest && [closest.x, 0, closest.z];
}

/** A shove already has a star of its own, a touch gets one from here. */
function tellPass({ to, from }: Pass, pawns: readonly Pawn[]): Happening {
  const text = "Heiß!";
  const isShoved = pawns[to]?.shovedBy !== undefined;
  return from === undefined || isShoved
    ? { kind: "TAKE", position: to, text }
    : { kind: "HIT", position: to, by: from, text };
}

/** Tells who has got it, and who had it for too long. */
class Reporter {
  readonly #yard: PotatoYard;

  constructor(yard: PotatoYard) {
    this.#yard = yard;
  }

  findHappenings(
    { phase, seenStep, pawns }: Moment,
    before: Moment,
  ): Happening[] {
    if (phase !== "PLAYING") return [];
    const isNew = (step: number) => step > before.seenStep && step <= seenStep;
    return this.#yard.details.potatoes.flatMap((potato): Happening[] => {
      const { burst } = potato;
      const pass = findPass(potato, seenStep);
      const got: Happening[] =
        pass && isNew(pass.step) ? [tellPass(pass, pawns)] : [];
      if (!burst || !hasBurst(potato, seenStep) || !isNew(burst.step)) {
        return got;
      }
      return [
        { kind: "HIT", position: burst.position, text: "PLATSCH!" },
        ...burst.splashed.map((position) => ({
          kind: "HIT" as const,
          position,
        })),
      ];
    });
  }
}

function tellNews(
  { potatoes }: HotPotatoDetails,
  { seenStep }: Moment,
  names: readonly string[],
): string {
  const latest = potatoes
    .flatMap(({ burst }) => burst ?? [])
    .findLast(({ step }) => step <= seenStep && seenStep < step + newsSteps);
  return latest ? `PLATSCH! ${names[latest.position] ?? ""} ist Püree.` : "";
}
