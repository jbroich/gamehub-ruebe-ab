import {
  Ball,
  createWreckingBallPawns,
  findSwing,
  isInLane,
  wreckingBall as rules,
  type WreckingBallDetails,
} from "../../../shared/minigames/wrecking-ball.ts";
import { findDistance } from "../../../shared/minigames/circle.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { wreckingBallDemo } from "./demo.ts";
import { leanAside } from "./dodge.ts";
import { createFlatWreckingBall } from "./flat-picture.ts";
import { createWreckingBallSounds } from "./sounds.ts";

/** For so many steps, something is news. */
const newsSteps = 1.2 * stepsPerSecond;
/** Whoever is still in the shadow so long before the ball should run. */
const warnSteps = 0.5 * stepsPerSecond;

export const wreckingBall: Minigame = {
  title: "Abrissbirne",
  motto: "Rein, Lohn holen, raus",
  goal: "Wer am Ende die meisten Lohntüten hat, gewinnt.",
  explanation:
    "Sie landen immer im Schatten, kurz bevor die Birne da durchrauscht. Wer fliegt, verliert eine.",
  demo: wreckingBallDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen" },
    { keys: "Umschalt oder J", meaning: "Schubsen" },
  ],
  verdicts: { winner: "Nerven aus Stahl", others: "Hat Beulen" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return names.length === 1
      ? `DONG! ${list} fliegt.`
      : `DONG! ${list} fliegen.`;
  },

  start(details, figureCount) {
    const ball = new Ball(details as WreckingBallDetails);
    const reporter = new Reporter(ball);
    return {
      move: ball.move,
      waitingPawns: createWreckingBallPawns(figureCount),
      join(own) {
        reporter.own = own;
      },
      update(news) {
        ball.details = news as WreckingBallDetails;
      },
      adjust: (pawn, _, step) => leanAside(pawn, ball, step),
      readMeter({ step }) {
        const swing = ball.findShadow(step)?.swing ?? findSwing(step);
        const left = rules.swingCount - swing.number;
        return {
          value: String(left),
          caption: left === 1 ? "Schwung" : "Schwünge",
        };
      },
      describePawn: (position, moment) => describePawn(ball, position, moment),
      readScore: (position) => ({ value: ball.details.points[position] ?? 0 }),
      findHappenings: (moment) => reporter.findHappenings(moment),
      findTarget: (own, moment) => findGoal(ball, own, moment),
      tellNews: (moment, names) => tellNews(ball, moment, names),
      async loadScenery() {
        const { buildWreckingBallScenery, fieldOfView } =
          await import("../../scene/wrecking-ball/wrecking-ball-scenery.ts");
        return { build: buildWreckingBallScenery(ball), fieldOfView };
      },
      flatPicture: createFlatWreckingBall(ball),
      sounds: createWreckingBallSounds(ball),
    };
  },
};

function describePawn(
  { details: { points } }: Ball,
  position: number,
  { pawns }: Moment,
): string {
  const pawn = pawns[position];
  if (pawn && hasFallen(pawn)) return "fliegt";
  const count = points[position] ?? 0;
  return count === 1 ? "1 Lohntüte" : `${count} Lohntüten`;
}

/** Into the shadow for the closest packet, and out of it when it gets late. */
function findGoal(
  ball: Ball,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn || hasFallen(pawn)) return undefined;
  const [closest] = ball.details.packets
    .filter(({ taken, smashedAt }) => !taken && step < smashedAt - warnSteps)
    .toSorted(
      (one, other) => findDistance(one, pawn) - findDistance(other, pawn),
    );
  return closest && [closest.x, 0, closest.z];
}

/** Tells who flies, and the own player when it is time to leave. */
class Reporter {
  own = -1;
  readonly #ball: Ball;
  #toldHit = 0;
  /** In this swing, the own player was warned already. */
  #warnedIn = -1;

  constructor(ball: Ball) {
    this.#ball = ball;
  }

  findHappenings({ phase, pawns, step }: Moment): Happening[] {
    if (phase !== "PLAYING") return [];
    const happenings: Happening[] = [];
    const { lastHit } = this.#ball.details;
    if (lastHit && lastHit.step > this.#toldHit && step >= lastHit.step) {
      this.#toldHit = lastHit.step;
      if (step < lastHit.step + newsSteps) {
        happenings.push({
          kind: "HIT",
          position: lastHit.position,
          text: "DONG!",
        });
      }
    }
    const pawn = pawns[this.own];
    const shadow = this.#ball.findShadow(step);
    if (!pawn || hasFallen(pawn) || !shadow) return happenings;
    const { swing, lane } = shadow;
    if (swing.number === this.#warnedIn || !isInLane(pawn, lane)) {
      return happenings;
    }
    const left = this.#ball.findArrival(swing, pawn) - step;
    if (left > 0 && left < warnSteps) {
      this.#warnedIn = swing.number;
      happenings.push({ kind: "WARN", position: this.own, text: "Raus da!" });
    }
    return happenings;
  }
}

function tellNews(
  { details: { lastHit } }: Ball,
  { step }: Moment,
  names: readonly string[],
): string {
  if (!lastHit || step < lastHit.step || step > lastHit.step + newsSteps) {
    return "";
  }
  const { position, by } = lastHit;
  const name = names[position] ?? "";
  if (by === undefined) return wreckingBall.describeExit([name]);
  return `DONG! ${names[by] ?? ""} schubst ${name} vor die Birne.`;
}
