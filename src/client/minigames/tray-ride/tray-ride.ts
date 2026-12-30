import {
  type HazardKind,
  iceRamp,
} from "../../../shared/minigames/ice-ramp.ts";
import {
  createTrays,
  guessRider,
  readTray,
  TrayRun,
  type TrayRideDetails,
  wayOf,
} from "../../../shared/minigames/tray-ride.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { trayRideDemo } from "./demo.ts";
import { createFlatTrayRide } from "./flat-picture.ts";
import { Places } from "./places.ts";
import { createTrayRideSounds } from "./sounds.ts";

export const trayRide: Minigame = {
  title: "Schlittenfahrt",
  motto: "Auf dem Backblech durchs Kühlhaus",
  goal: "Sei als Erstes unten!",
  demo: trayRideDemo,
  explanation:
    "Gelbe Bretter schleudern dich über Lücken. Wer sich oben dreht, landet mit Schwung.",
  keys: [
    { keys: "A, D oder ←, →", meaning: "Lenken" },
    { keys: "Leertaste", meaning: "Rammen, oben drehen" },
  ],
  verdicts: { winner: "Zuerst in den Kartons", others: "Friert noch am Blech" },

  // Nobody ever goes out, they only arrive late.
  describeExit: () => "",

  start(details, figureCount) {
    const { seed } = details as TrayRideDetails;
    const run = new TrayRun({ seed, figureCount });
    const places = new Places();
    return {
      move: run.move,
      guessInput: guessRider,
      waitingPawns: createTrays({ seed, figureCount }),
      // Everything follows from the seed.
      update: () => undefined,
      readMeter,
      readScore: (position, moment) => places.readScore(position, moment),
      findHappenings,
      describePawn: (position, moment) =>
        describePawn(position, moment, places),
      tellNews,
      async loadScenery() {
        const { buildTrayRideScenery, fieldOfView } =
          await import("../../scene/tray-ride/tray-ride-scenery.ts");
        return { build: buildTrayRideScenery(run), fieldOfView };
      },
      flatPicture: createFlatTrayRide(run),
      sounds: createTrayRideSounds(run),
    };
  },
};

function readMeter({ pawns }: Moment) {
  const first = Math.max(...pawns.map(wayOf));
  const left = Math.max(0, Math.ceil(iceRamp.length - first));
  return { value: `${left} m`, caption: "bis unten" };
}

/** What it sounds like, on paper, to slide into something. */
const noises: Record<HazardKind, string> = {
  BLOCK: "Klirr!",
  HAM: "Schinken!",
  FORKLIFT: "Rums!",
  GAP: "Lücke!",
};

function findHappenings({ pawns }: Moment, before: Moment): Happening[] {
  return pawns.flatMap((pawn, position): Happening[] => {
    const last = before.pawns[position];
    if (!last) return [];
    const [tray, wasTray] = [readTray(pawn), readTray(last)];
    if (tray.place > 0 && wasTray.place === 0) {
      return [{ kind: "BRING", position, text: `${tray.place}. Platz` }];
    }
    if (tray.crash && !wasTray.crash) {
      const at = [pawn.x, pawn.y + 1, pawn.z] as const;
      return [{ kind: "HIT", position, at, text: noises[tray.crash] }];
    }
    if (wasTray.hasTurned && !tray.hasTurned) {
      return [{ kind: "TAKE", position, text: "Schwung!" }];
    }
    if (hasWobbled(pawn, last)) {
      return [{ kind: "LOSE", position, text: "Verdreht!" }];
    }
    const by = pawn.shovedBy;
    if (by !== undefined && last.shovedBy === undefined) {
      return [{ kind: "HIT", position, by, text: "Weg da!" }];
    }
    return [];
  });
}

/** Landed before the turn was over. */
function hasWobbled(pawn: Pawn, last: Pawn): boolean {
  return readTray(last).trick > 0 && isWobbling(pawn) && !isWobbling(last);
}

function isWobbling(pawn: Pawn): boolean {
  const { crash } = readTray(pawn);
  return pawn.staggerSteps > 0 && pawn.shovedBy === undefined && !crash;
}

function describePawn(
  position: number,
  moment: Moment,
  places: Places,
): string {
  const { phase, pawns } = moment;
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "EXPLAINING") return "fettet das Blech";
  if (phase === "COUNTDOWN") return "hält sich fest";
  const { place, crash, boost, trick } = readTray(pawn);
  if (place > 0) return "in den Kartons";
  if (crash) return "auf dem Bauch";
  if (pawn.shovedBy !== undefined) return "dreht sich";
  if (isWobbling(pawn)) return "eiert";
  if (trick > 0) return "dreht eine Schraube";
  if (boost > 0) return "hat Schwung";
  const rank = places.placeOf(position, moment);
  if (rank === 1) return "in Führung";
  return rank === pawns.length ? "Rote Laterne" : "holt auf";
}

/** From then on, everybody else has to hurry. */
function tellNews({ pawns, phase }: Moment, names: readonly string[]): string {
  if (phase !== "PLAYING") return "";
  const first = pawns.findIndex((pawn) => readTray(pawn).place === 1);
  return first < 0 ? "" : `${names[first]} ist unten. Beeilung!`;
}
