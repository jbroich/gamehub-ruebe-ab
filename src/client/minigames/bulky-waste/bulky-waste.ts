import {
  type BulkyWasteDetails,
  bulkyWaste as rules,
  createBulkyWastePawns,
  createYardMove,
  type Drop,
  findFlatSteps,
  findRadius,
  isInOnePiece,
  isJunk,
  type JunkKind,
} from "../../../shared/minigames/bulky-waste.ts";
import { findDistance } from "../../../shared/minigames/circle.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { bulkyWasteDemo } from "./demo.ts";
import { createFlatBulkyWaste } from "./flat-picture.ts";
import { createBulkyWasteSounds } from "./sounds.ts";
import { junkWords } from "./words.ts";

/** For so many steps, something is news. */
const newsSteps = 1.5 * stepsPerSecond;
/** Whoever is still below junk so long before it lands should run. */
const warnSteps = 0.65 * stepsPerSecond;
/** The others are shown in the past, so this much deeper below it is certain. */
const certainty = 0.35;

/** What a page knows about the yard. The scene and the flat picture share it. */
export interface Courtyard {
  details: BulkyWasteDetails;
}

export const bulkyWaste: Minigame = {
  title: "Sperrmüll",
  motto: "Fang Krempel, kein Klavier",
  goal: "Wer am Ende das meiste im Korb hat, gewinnt.",
  explanation:
    "Wo ein Stern ist, kommt was Gutes. Wer unter einem Kreuz bleibt, verliert Beute, und alle dürfen ran.",
  demo: bulkyWasteDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen" },
    { keys: "Umschalt oder J", meaning: "Schubsen" },
  ],
  verdicts: { winner: "Der Keller ist voll", others: "Selber Sperrmüll" },

  // Everybody gets up again.
  describeExit: () => "",

  start(details, figureCount) {
    const yard: Courtyard = { details: details as BulkyWasteDetails };
    const reporter = new Reporter(yard);
    return {
      move: createYardMove(() => yard.details, figureCount),
      waitingPawns: createBulkyWastePawns(figureCount),
      sounds: createBulkyWasteSounds(yard),
      join(own) {
        reporter.own = own;
      },
      update(news) {
        yard.details = news as BulkyWasteDetails;
      },
      adjust: (pawn, seenStep, step) =>
        lieDownInTime(pawn, yard, seenStep, step),
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, rules.lastStep - step) / stepsPerSecond),
        ),
        caption: "bis zur Müllabfuhr",
      }),
      describePawn: (position, moment) => describePawn(yard, position, moment),
      readScore: (position) => ({ value: yard.details.points[position] ?? 0 }),
      findHappenings: (moment) => reporter.findHappenings(moment),
      findTarget: (own, moment) => findGoal(yard, own, moment),
      tellNews: (moment, names) => tellNews(yard, moment, names),
      async loadScenery() {
        const { buildBulkyWasteScenery, fieldOfView } =
          await import("../../scene/bulky-waste/bulky-waste-scenery.ts");
        return { build: buildBulkyWasteScenery(yard), fieldOfView };
      },
      flatPicture: createFlatBulkyWaste(yard),
    };
  },
};

function isBelow(
  { details }: Courtyard,
  { kind, x, z }: Drop,
  place: { readonly x: number; readonly z: number },
  margin = 0,
): boolean {
  if (!isJunk(kind)) return false;
  const reach = findRadius(kind, details.figureCount) + rules.touch - margin;
  return findDistance({ x, z }, place) < reach;
}

/**
 * Junk lands when the own figure needs it to, but everybody else is shown a bit
 * in the past, where they would still stand right in the middle of a piano. So
 * whoever cannot get away anymore already lies down.
 */
export function lieDownInTime(
  pawn: Pawn,
  yard: Courtyard,
  seenStep: number,
  step: number,
): Pawn {
  if (findFlatSteps(pawn) > 0 || yard.details.isOver) return pawn;
  const drop = yard.details.drops.find(({ landsAt, kind }) => {
    return isJunk(kind) && seenStep < landsAt && landsAt <= step;
  });
  if (!drop) return pawn;
  const seconds = (drop.landsAt - seenStep) / stepsPerSecond;
  const place = {
    x: pawn.x + pawn.velocityX * seconds,
    z: pawn.z + pawn.velocityZ * seconds,
  };
  const isCaught =
    isBelow(yard, drop, place, certainty) &&
    isBelow(yard, drop, pawn, certainty);
  if (!isCaught) return pawn;
  const flatSteps = rules.flatSteps - Math.floor(step - drop.landsAt);
  return { ...pawn, ...{ flatSteps } };
}

/** What lies on top of somebody, if anything does. */
export function findBurden(
  { details: { lastHits } }: Courtyard,
  position: number,
  pawn: Pawn | undefined,
): JunkKind | undefined {
  if (findFlatSteps(pawn) === 0) return undefined;
  return lastHits.findLast((hit) => hit.position === position)?.kind;
}

function describePawn(
  yard: Courtyard,
  position: number,
  { pawns }: Moment,
): string {
  const pawn = pawns[position];
  if (findFlatSteps(pawn) === 0) return "sammelt";
  const kind = findBurden(yard, position, pawn);
  return kind ? junkWords[kind].place : "liegt flach";
}

/** The closest good thing that somebody can still get. */
function findGoal(
  { details: { drops, loose } }: Courtyard,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn || findFlatSteps(pawn) > 0) return undefined;
  const falling = drops.filter(
    (drop) => !isJunk(drop.kind) && !drop.taken && isInOnePiece(drop, step),
  );
  const [closest] = [...falling, ...loose].toSorted(
    (one, other) => findDistance(one, pawn) - findDistance(other, pawn),
  );
  return closest && [closest.x, 0, closest.z];
}

/** Tells who was hit, who got the tooth, and the own player when to leave. */
class Reporter {
  own = -1;
  readonly #yard: Courtyard;
  /** Every hit and every tooth is only told once. */
  readonly #told = new Set<string>();

  constructor(yard: Courtyard) {
    this.#yard = yard;
  }

  findHappenings({ phase, pawns, step }: Moment): Happening[] {
    if (phase !== "PLAYING") return [];
    const { drops, lastHits } = this.#yard.details;
    const happenings: Happening[] = [];
    for (const { step: hitAt, position, kind } of lastHits) {
      if (step < hitAt || step > hitAt + newsSteps) continue;
      if (!this.#isNew(`hit ${hitAt} ${position}`)) continue;
      const text = junkWords[kind].noise;
      happenings.push({ kind: "HIT", position, text });
    }
    const pawn = pawns[this.own];
    for (const drop of drops) {
      const { id, kind, taken, landsAt } = drop;
      if (kind === "TOOTH" && taken && this.#isNew(`tooth ${id}`)) {
        const position = taken.by;
        happenings.push({ kind: "TAKE", position, text: "Goldzahn!" });
      }
      const left = landsAt - step;
      const isUrgent = left > 0 && left < warnSteps;
      if (!pawn || !isUrgent || findFlatSteps(pawn) > 0) continue;
      if (isBelow(this.#yard, drop, pawn) && this.#isNew(`warning ${id}`)) {
        happenings.push({ kind: "WARN", position: this.own, text: "Weg da!" });
      }
    }
    return happenings;
  }

  #isNew(news: string): boolean {
    if (this.#told.has(news)) return false;
    this.#told.add(news);
    return true;
  }
}

function tellNews(
  { details: { drops, lastHits } }: Courtyard,
  { step }: Moment,
  names: readonly string[],
): string {
  const isNews = (at: number) => step >= at && step <= at + newsSteps;
  const wardrobe = drops.find(({ kind }) => kind === "WARDROBE");
  if (wardrobe && isNews(wardrobe.thrownAt)) return "Weg da, der Schrank!";
  const hit =
    lastHits.findLast(({ step: at, by }) => by !== undefined && isNews(at)) ??
    lastHits.findLast(({ step: at }) => isNews(at));
  if (!hit) return "";
  const { position, by, kind } = hit;
  const name = names[position] ?? "";
  const { goal, place } = junkWords[kind];
  if (by !== undefined) return `${names[by] ?? ""} schubst ${name} ${goal}!`;
  return kind === "DIAPERS"
    ? `${name} ist ${place}.`
    : `${name} liegt ${place}.`;
}
