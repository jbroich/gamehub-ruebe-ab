import {
  Canal,
  countHits,
  createSewerPawns,
  sewer as rules,
  type SewerDetails,
} from "../../../shared/minigames/sewer.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import { findFalls } from "../alarm.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { formatSpeed, formatTime } from "../frame/numbers.ts";
import { Outlived } from "../outlived.ts";
import { createFlatSewer } from "./flat-picture.ts";
import { createSewerSounds } from "./sounds.ts";

export const sewer: Minigame = {
  title: "Kanalratte",
  motto: "Surf auf dem Deckel und zieh die Rübe ein",
  explanation:
    "Unterm Markt geht’s abwärts, und zwar immer schneller. Jeder Treffer wirft dich eine Reihe zurück. Nach dem dritten gehst du baden.",
  keys: [
    { keys: "A, D oder ←, →", meaning: "Lenken. Kurven tragen dich raus" },
    { keys: "S oder ↓", meaning: "Ducken, wenn ein Rohr kommt" },
    { keys: "Leertaste", meaning: "Springen, über Balken und Ratten" },
    { keys: "Umschalt oder J", meaning: "Schubsen. Am besten ins Fett" },
  ],
  verdicts: { winner: "Oberste Kanalratte", others: "Baden gegangen" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return names.length === 1
      ? `${list} geht baden.`
      : `${list} gehen zusammen baden.`;
  },

  start(details) {
    const { seed, figureCount, endsAt } = details as SewerDetails;
    const canal = new Canal(seed, figureCount);
    canal.endsAt = endsAt ?? Infinity;
    const outlived = new Outlived();
    return {
      move: canal.move,
      waitingPawns: createSewerPawns(seed, figureCount),
      update(news) {
        canal.endsAt = (news as SewerDetails).endsAt ?? Infinity;
      },
      readMeter: ({ step }) => ({
        value: formatTime(Math.min(step, canal.endsAt) / stepsPerSecond),
        caption: `Brühe ${formatSpeed(canal.speedAt(Math.ceil(step)))} km/h`,
      }),
      describePawn,
      readScore: (position, moment) => outlived.readScore(position, moment),
      findHappenings: (moment, before) => [
        ...findHits(moment, before),
        ...findFalls(moment, before, "Platsch!"),
      ],
      async loadScenery() {
        const { buildSewerScenery, fieldOfView } =
          await import("../../scene/sewer/sewer-scenery.ts");
        return { build: buildSewerScenery(canal), fieldOfView };
      },
      flatPicture: createFlatSewer(canal),
      sounds: createSewerSounds(canal),
    };
  },
};

/** Who has just hit something, and how many tries that leaves them. */
function findHits({ pawns }: Moment, before: Moment): Happening[] {
  return pawns.flatMap((pawn, position) => {
    const last = before.pawns[position];
    const isHit = last && last.velocityZ <= 0 && pawn.velocityZ > 0;
    if (!isHit || hasFallen(pawn)) return [];
    const left = rules.rowCount - countHits(pawn);
    return [{ kind: "HIT", position, text: `Noch ${left}!` }];
  });
}

/** Three rows, so three states. The first one is by far the best. */
const conditions = ["blitzsauber", "eine Beule", "zwei Beulen"];

function describePawn(position: number, moment: Moment): string {
  const { phase, pawns, winners } = moment;
  const pawn = pawns[position];
  if (!pawn) return "";
  if (hasFallen(pawn)) return "badet";
  if (phase === "EXPLAINING") return "noch trocken";
  if (phase === "COUNTDOWN") return "am Deckel";
  if (phase === "RANKING") {
    return winners.includes(position) ? "trocken" : "schwimmt oben";
  }
  if (pawn.velocityZ > 0) return "Aua!";
  const hits = countHits(pawn);
  return conditions[Math.min(hits, rules.rowCount - 1)] ?? "";
}
