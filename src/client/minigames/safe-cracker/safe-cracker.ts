import {
  createCrackers,
  safeCracker as rules,
  type SafeCrackerDetails,
  type SafeCrackerSecrets,
  turnDials,
} from "../../../shared/minigames/safe-cracker.ts";
import type { Minigame } from "../minigame.ts";
import { createFlatSafeCracker } from "./flat-picture.ts";
import { Locks } from "./locks.ts";
import { createSafeCrackerSounds } from "./sounds.ts";

export const safeCracker: Minigame = {
  title: "Tresorknacker",
  motto: "Knack das Schloss nach Gehör, bevor es der andere tut",
  explanation: `Dreh am Rad, bis die Nadel zittert: Da hakt es. Genau dort loslassen und stillhalten, dann springt ein Bolzen auf. Wer zuerst ${rules.boltCount} auf hat, räumt ab.`,
  keys: [
    { keys: "A, D oder ←, →", meaning: "Drehen. Antippen für ganz wenig" },
    { keys: "Loslassen", meaning: "Hält sofort an" },
  ],
  verdicts: { winner: "Abgeräumt", others: "Erwischt" },

  /** Nobody leaves without the content of the safe. */
  describeExit: () => "",

  start(details, _, privateDetails) {
    const locks = new Locks(
      details as SafeCrackerDetails,
      privateDetails as SafeCrackerSecrets | undefined,
    );
    return {
      move: turnDials,
      waitingPawns: createCrackers(),
      update: (news, secrets) =>
        locks.update(
          news as SafeCrackerDetails,
          secrets as SafeCrackerSecrets | undefined,
        ),
      readMeter: () => ({
        value: `${locks.countOf(0)}:${locks.countOf(1)}`,
        caption: `bis ${rules.boltCount} Bolzen`,
      }),
      describePawn(position, { phase, winners }) {
        if (phase === "EXPLAINING") return "wärmt die Finger";
        if (phase === "RANKING") {
          return winners.includes(position) ? "steinreich" : "hört die Sirene";
        }
        const count = locks.countOf(position);
        return count === 1 ? "1 Bolzen auf" : `${count} Bolzen auf`;
      },
      async loadScenery() {
        const { buildSafeCrackerScenery, fieldOfView } =
          await import("../../scene/safe-cracker/safe-cracker-scenery.ts");
        return { build: buildSafeCrackerScenery(locks), fieldOfView };
      },
      flatPicture: createFlatSafeCracker(locks),
      sounds: createSafeCrackerSounds(locks),
    };
  },
};
