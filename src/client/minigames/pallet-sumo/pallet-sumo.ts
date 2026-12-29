import { isDecisive } from "../../../shared/minigames/duel.ts";
import {
  countPoints,
  createPalletSumoPawns,
  isWon,
  Pallet,
  palletSumo as rules,
  type PalletSumoDetails,
} from "../../../shared/minigames/pallet-sumo.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { palletSumoDemo } from "./demo.ts";
import { Falls } from "./falls.ts";
import { createFlatPalletSumo } from "./flat-picture.ts";
import { createPalletSumoSounds } from "./sounds.ts";

export const palletSumo: Minigame = {
  title: "Palettensumo",
  motto: "Schubs die Konkurrenz ins Hafenbecken",
  goal: "Schubs die Konkurrenz dreimal ins Wasser!",
  demo: palletSumoDemo,
  explanation: "Beeil dich: Die Palette bröckelt von außen weg.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen" },
    { keys: "Umschalt oder J", meaning: "Schubsen" },
    { keys: "Leertaste", meaning: "Springen" },
  ],
  verdicts: { winner: "Steht noch", others: "Säuft ab" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return names.length === 1 ? `${list} geht baden.` : `${list} gehen baden.`;
  },

  start(details) {
    const pallet = new Pallet(details as PalletSumoDetails);
    const falls = new Falls(pallet);
    return {
      move: pallet.move,
      waitingPawns: createPalletSumoPawns(),
      update(news) {
        pallet.details = news as PalletSumoDetails;
      },
      readMeter: (moment) => ({
        value: countPoints(falls.list(moment)).join(":"),
        caption: `${rules.pointsToWin} Punkte gewinnen`,
      }),
      describePawn: (position, moment) =>
        describePawn(pallet, position, moment),
      readScore: (position, moment) => falls.readScore(position, moment),
      readBreak: (moment, names) => falls.readBreak(moment, names),
      isDecisive: (moment) =>
        isDecisive(countPoints(falls.list(moment)), rules.pointsToWin),
      findHappenings: (moment, before) => falls.findHappenings(moment, before),
      async loadScenery() {
        const { buildPalletSumoScenery, fieldOfView } =
          await import("../../scene/pallet-sumo/pallet-sumo-scenery.ts");
        return { build: buildPalletSumoScenery(pallet), fieldOfView };
      },
      flatPicture: createFlatPalletSumo(pallet),
      sounds: createPalletSumoSounds(pallet),
    };
  },
};

/** Closer to an edge than this, one shove is enough. */
const dangerDistance = 1;
/** Nobody jumps that high, so the crane must have let them go. */
const droppedFrom = 1.5;

function describePawn(
  pallet: Pallet,
  position: number,
  { phase, pawns, step, winners }: Moment,
): string {
  const pawn = pawns[position];
  const { falls } = pallet.details;
  if (!pawn) return "";
  if (hasFallen(pawn)) return isWon(falls) ? "säuft ab" : "geht baden";
  if (phase === "RANKING" && winners.includes(position)) return "steht noch";
  if (pawn.y > droppedFrom) return "am Haken";
  if (pawn.staggerSteps > 0) return "wird geschubst";
  if (phase === "PLAYING" && isAtEdge(pallet, pawn, step)) return "am Abgrund";
  const isWet = falls.some(({ loser }) => loser === position);
  return isWet ? "klatschnass" : "noch trocken";
}

function isAtEdge(pallet: Pallet, { x, z }: Pawn, step: number): boolean {
  const { center, halfWidth, halfDepth } = pallet.arenaAt(step);
  // On the last planks, everybody is close to an edge.
  const reach = Math.min(dangerDistance, halfWidth / 2);
  return (
    Math.abs(x - center.x) > halfWidth - reach ||
    Math.abs(z - center.z) > halfDepth - reach
  );
}
