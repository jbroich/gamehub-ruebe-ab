import {
  crateCraze as rules,
  createWaitingPawns,
  lastStep,
  measureTower,
  movePawn,
  windAt,
  Yard,
  type CrateCrazeDetails,
} from "../../../shared/minigames/crate-craze.ts";
import { shapeOf } from "../../../shared/minigames/crate-tower.ts";
import { idle, stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Happening, Meter, Minigame, Score } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { crateCrazeDemo } from "./demo.ts";
import { createFlatCrateCraze } from "./flat-picture.ts";

export const crateCraze: Minigame = {
  title: "Stapelwahn",
  motto: "Bau den höchsten Kistenturm, bevor er kippt",
  goal: "Wer nach dem Sturm den höchsten Turm hat, gewinnt",
  explanation: "Je länger eine Kiste hängt, desto ruhiger pendelt sie.",
  demo: crateCrazeDemo,
  keys: [{ keys: "Leertaste", meaning: "Kiste loslassen" }],
  verdicts: { winner: "Turmhoch überlegen", others: "Zu kurz geraten" },
  // Nobody is ever out, they only lose their towers.
  describeExit: () => "",

  start(details, figureCount) {
    const yard = new Yard(figureCount);
    yard.learn(details as CrateCrazeDetails);
    const scale = new Scale(yard);
    return {
      join: (own) => scale.join(own),
      readScore: (position, moment) => scale.read(position, moment),
      findHappenings: (moment, before) => scale.findFalls(moment, before),
      move: (pawns, inputs, step) =>
        pawns.map((pawn, position) =>
          movePawn(yard, position, pawn, inputs[position] ?? idle, step),
        ),
      waitingPawns: createWaitingPawns(figureCount),
      update: (news) => yard.learn(news as CrateCrazeDetails),
      readMeter: (moment) => readMeter(yard, moment),
      describePawn: (position, moment) => describePawn(yard, position, moment),
      tellNews: (moment, names) => tellNews(yard, moment, names),
      async loadScenery() {
        const { buildCrateCrazeScenery, fieldOfView } =
          await import("../../scene/crate-craze/crate-craze-scenery.ts");
        return { build: buildCrateCrazeScenery(yard), fieldOfView };
      },
      flatPicture: createFlatCrateCraze(yard),
    };
  },
};

/** For the strongest gust of the storm, in kilometers per hour. */
const worstStorm = 118;
const strongestWind = 1.4;

function readMeter({ gusts }: Yard, { step }: Moment): Meter {
  const left = rules.buildSteps - step;
  if (left > 0) {
    const isGusty = gusts.some(
      ({ startsAt, steps }) => step < startsAt + steps && startsAt < step + 45,
    );
    return {
      value: formatTime(Math.ceil(left / stepsPerSecond)),
      caption: isGusty ? "Böe von links!" : "bis zum Sturm",
    };
  }
  const speed = (windAt(gusts, Math.round(step)) / strongestWind) * worstStorm;
  return { value: speed.toFixed(0), caption: "km/h Sturm" };
}

/** Measures all towers, and notices when one of them breaks. */
class Scale {
  readonly #yard: Yard;
  #own = -1;
  /** What is written, by the position, and for how many crates. */
  readonly #known = new Map<number, { count: number; height: number }>();

  constructor(yard: Yard) {
    this.#yard = yard;
  }

  join(own: number): void {
    this.#own = own;
  }

  /**
   * Only new when a crate lands or falls, because a tower that settles changes by
   * a centimeter again and again.
   */
  read(position: number, moment: Moment): Score {
    const { tower } = this.#yard.siteAt(
      position,
      this.#stepOf(position, moment),
    );
    const count = tower.crates.length;
    let known = this.#known.get(position);
    if (known?.count !== count || moment.step >= lastStep) {
      known = { count, height: measureTower(tower) };
      this.#known.set(position, known);
    }
    return { value: known.height, text: formatHeight(known.height) };
  }

  findFalls(moment: Moment, before: Moment): Happening[] {
    if (moment.phase !== "PLAYING") return [];
    return moment.pawns.flatMap((_, position): Happening[] => {
      const [now, last] = [moment, before].map(
        (one) =>
          this.#yard.siteAt(position, this.#stepOf(position, one)).collapse,
      );
      const isNew = now !== undefined && now.step !== last?.step;
      return isNew ? [{ kind: "LOSE", position, text: "Kippt!" }] : [];
    });
  }

  /** The own tower is shown ahead of the others. */
  #stepOf(position: number, { step, seenStep }: Moment): number {
    const shown = position === this.#own ? step : seenStep;
    return Math.min(lastStep, Math.max(0, Math.floor(shown)));
  }
}

/** So long, everybody laughs about a tower that is gone. */
const newsSteps = 1.6 * stepsPerSecond;
/** With more strain than this, everybody sees that a tower does not like it. */
const shaky = 0.62;
const almostGone = 0.82;

function describePawn(yard: Yard, position: number, moment: Moment): string {
  const { phase, seenStep } = moment;
  if (phase === "EXPLAINING") return "schwindelfrei";
  if (phase === "COUNTDOWN") return "kratzt sich";
  // Afterwards, towers may still settle a bit, but the ranking is done.
  const step = Math.min(lastStep, Math.floor(seenStep));
  const site = yard.siteAt(position, step);
  const heights = Array.from({ length: yard.figureCount }, (_, other) =>
    measureTower(yard.siteAt(other, step).tower),
  );
  const own = heights[position] ?? 0;
  const height = formatHeight(own);
  if (phase === "RANKING") return height;
  const { collapse } = site;
  if (collapse && step - collapse.step < newsSteps) return "Brennholz";
  const strain = Math.max(0, ...shapeOf(site.tower).strains.map(Math.abs));
  if (strain > almostGone) return "kippt gleich";
  if (strain > shaky) return "wackelt";
  const isLeading = heights.every(
    (other, index) => index === position || other < own,
  );
  return isLeading ? `${height}, vorn` : height;
}

function formatHeight(centimeters: number): string {
  return `${(centimeters / 100).toFixed(2).replace(".", ",")} m`;
}

/** The end comes first, then the weather, then whoever is unlucky. */
function tellNews(
  yard: Yard,
  { phase, step, seenStep }: Moment,
  names: readonly string[],
): string {
  if (phase !== "PLAYING") return "";
  const { buildSteps, noticeSteps } = rules;
  if (step > buildSteps) return "Feierabend. Jetzt kommt der Sturm.";
  const isAnnounced = yard.gusts.some(
    ({ startsAt }) =>
      startsAt < buildSteps && step < startsAt && step > startsAt - noticeSteps,
  );
  if (isAnnounced) return "Obacht, Böe von links!";
  const now = Math.floor(seenStep);
  const latest = names
    .map((name, position) => ({
      name,
      collapse: yard.siteAt(position, now).collapse,
    }))
    .filter(
      ({ collapse }) =>
        collapse &&
        collapse.pieces.length > 1 &&
        now - collapse.step < newsSteps,
    )
    .toSorted(
      (one, other) => (other.collapse?.step ?? 0) - (one.collapse?.step ?? 0),
    )[0];
  return latest ? `Der Turm von ${latest.name} ist jetzt Brennholz.` : "";
}
