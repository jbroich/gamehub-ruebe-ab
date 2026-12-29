import {
  createSausageRopePawns,
  findJumpHeight,
  readSkipping,
  Row,
  type SausageRopeDetails,
} from "../../../shared/minigames/sausage-rope.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { sausageRopeDemo } from "./demo.ts";
import { createFlatSausageRope } from "./flat-picture.ts";
import { HitWatch, type Sweep } from "./hit-watch.ts";
import { createSausageRopeSounds } from "./sounds.ts";

/** For so many steps, something is news. */
const newsSteps = 1.1 * stepsPerSecond;
/** How much faster than a real jump a late one catches up. */
const catchUp = 2.4;

export const sausageRope: Minigame = {
  title: "Wurstspringen",
  motto: "Hoch, wenn die Wurst kommt",
  goal: "Wer am Ende die wenigsten Beulen hat, gewinnt.",
  explanation:
    "Die Köche zögern gern und schwingen auch mal andersrum. Wer nur hüpft, liegt.",
  demo: sausageRopeDemo,
  keys: [{ keys: "Leertaste", meaning: "Springen" }],
  verdicts: { winner: "Leicht wie Luft", others: "Hat Beulen" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return `KLATSCH! ${list} ${names.length === 1 ? "fliegt" : "fliegen"}.`;
  },

  start(details, figureCount) {
    const row = new Row(details as SausageRopeDetails);
    const hits = new HitWatch();
    return {
      move: row.move,
      waitingPawns: createSausageRopePawns(figureCount),
      join(own) {
        row.own = own;
      },
      update(news) {
        row.details = news as SausageRopeDetails;
      },
      adjust(pawn, seenStep, step) {
        row.lag = Math.max(0, step - seenStep);
        return catchUpWithChain(pawn, seenStep);
      },
      readMeter({ seenStep }) {
        const { isExtra, plannedCount } = row.details;
        if (isExtra) return { value: "!", caption: "Stechen" };
        const left = Math.max(1, plannedCount - countSweeps(row, seenStep));
        return {
          value: String(left),
          caption: left === 1 ? "Letzte Wurst" : "Schwünge",
        };
      },
      describePawn: (position, { pawns }) => describePawn(pawns[position]),
      readScore(position, { pawns }) {
        const pawn = pawns[position];
        if (!pawn) return undefined;
        return { value: readSkipping(pawn).bumps, isLowBest: true };
      },
      findHappenings: ({ phase, pawns }) =>
        phase === "PLAYING" ? hits.look(pawns).map(tellHit) : [],
      tellNews: (moment, names) => tellNews(row, moment, names),
      async loadScenery() {
        const { buildSausageRopeScenery, fieldOfView } =
          await import("../../scene/sausage-rope/sausage-rope-scenery.ts");
        return { build: buildSausageRopeScenery(row), fieldOfView };
      },
      flatPicture: createFlatSausageRope(row),
      sounds: createSausageRopeSounds(row),
    };
  },
};

/**
 * Everybody is judged by their own screen, on which the chain is a bit later than
 * on the server. So on all other screens, they seem to jump too late, although
 * they did not. Their pawn tells when they really took off.
 */
export function catchUpWithChain(pawn: Pawn, seenStep: number): Pawn {
  const { tookOffAt } = readSkipping(pawn);
  if (pawn.y <= 0 || pawn.staggerSteps > 0 || tookOffAt === undefined) {
    return pawn;
  }
  const shownAge = (9 - pawn.velocityY) * (stepsPerSecond / 30);
  const realAge = seenStep - tookOffAt;
  if (realAge <= shownAge) return pawn;
  const y = findJumpHeight(Math.min(realAge, shownAge * catchUp));
  return y > 0 ? { ...pawn, y } : { ...pawn, y: 0, velocityY: 0 };
}

/** The server may already know about one that nobody has seen yet. */
function countSweeps({ details }: Row, seenStep: number): number {
  const { sweepCount, lastSweepAt } = details;
  return lastSweepAt > seenStep ? sweepCount - 1 : sweepCount;
}

function tellHit({ position }: Sweep): Happening {
  return { kind: "HIT", position, text: "KLATSCH!" };
}

function describePawn(pawn: Pawn | undefined): string {
  if (!pawn) return "";
  const { bumps } = readSkipping(pawn);
  if (pawn.staggerSteps > 0) return "fliegt";
  if (bumps === 0) return "ohne Kratzer";
  return bumps === 1 ? "1 Beule" : `${bumps} Beulen`;
}

function tellNews(
  { details }: Row,
  { pawns, seenStep }: Moment,
  names: readonly string[],
): string {
  const isFresh = (step: number | undefined) =>
    step !== undefined && seenStep >= step && seenStep < step + newsSteps;
  const victims = names.filter((_, position) => {
    const pawn = pawns[position];
    return pawn && isFresh(readSkipping(pawn).sweptAt);
  });
  if (victims.length === names.length) return "KLATSCH! Alle auf einmal.";
  if (victims.length > 0) return sausageRope.describeExit(victims);
  const swing = details.swings.findLast(({ from }) => from <= seenStep);
  if (!swing) return "";
  if (swing.chain === 1 && swing.isFirst) return "Und jetzt zwei!";
  const { fall, side } = swing;
  const isTurned = fall && fall.side !== side && isFresh(fall.from);
  return isTurned ? "Andersrum!" : "";
}
