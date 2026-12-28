import {
  countHits,
  type MolePrivateDetails,
  type PassedGate,
  type Side,
  type Verdict,
} from "../../../shared/minigames/mole.ts";
import type { Moment } from "../moment.ts";
import type { MoleWatch } from "./mole-watch.ts";

const list = new Intl.ListFormat("de");
const sideWords: Readonly<Record<Side, string>> = {
  [-1]: "Links",
  0: "",
  1: "Rechts",
};

/**
 * Every note is about equally long, and all of them look the same. Whoever sits
 * next to a mole has to read it, a glance is not enough.
 */
export function writeNote(
  { isMole, partners }: MolePrivateDetails,
  names: readonly string[],
): string {
  if (!isMole) return "Du bist ehrlich. Bring den Tresor heil hier raus.";
  const [partner] = partners;
  if (partner === undefined) {
    return "Du bist der Maulwurf. Lass den Tresor krachen.";
  }
  return `Du und ${names[partner] ?? "noch wer"} seid die Maulwürfe. Lasst ihn krachen.`;
}

/** The rotten side is where the safe must not go. */
export function describeCrack(side: Side): string {
  return `${sideWords[side]} bricht es`;
}

/** Everybody saw who pulled, but nobody remembers it for long. */
export function describeGate(
  { rotten, pulls }: PassedGate,
  names: readonly string[],
): string {
  const culprits = names.filter((_, position) => pulls[position] === rotten);
  const place = `${sideWords[rotten]} war morsch.`;
  if (culprits.length === 0) return `${place} Da wollte keiner hin.`;
  const verb = culprits.length === 1 ? "zog" : "zogen";
  return `${place} Dahin ${verb} ${list.format(culprits)}.`;
}

/** The only thing everybody knows in advance. */
export function describePractice(side: Side): string {
  const other: Side = side === 1 ? -1 : 1;
  const [bad, good] = [sideWords[side], sideWords[other].toLowerCase()];
  return `Zum Üben: ${bad} ist morsch. Alle nach ${good}!`;
}

export function describeVerdict(
  { moles, accused, hasCrewWon }: Verdict,
  names: readonly string[],
): string {
  const culprits = list.format(moles.map((position) => names[position] ?? ""));
  const isAlone = moles.length === 1;
  const truth = `${culprits} ${isAlone ? "ist der Maulwurf" : "sind die Maulwürfe"}.`;
  if (accused.length === 0) return `Tresor ist durch. ${truth}`;
  const hits = countHits(accused, moles);
  const crewSize = accused.length - moles.length;
  if (hasCrewWon) {
    return `Erwischt! ${truth} ${hits} von ${crewSize} lagen richtig.`;
  }
  if (hits === 0) return `${truth} Keiner lag richtig.`;
  return hits === 1
    ? `${truth} Nur einer lag richtig.`
    : `${truth} Nur ${hits} von ${crewSize} lagen richtig.`;
}

/** What the card of somebody says. */
export function describeCarrier(
  watch: MoleWatch,
  position: number,
  moment: Moment,
): string {
  switch (watch.findStage(moment)) {
    case "WAITING":
      return "tut ganz ehrlich";
    case "SHOCKED":
      return "war’s nicht";
    case "ACCUSING": {
      const count = watch.countFingers(position, moment);
      if (count === 0) return "kein Finger";
      return count === 1 ? "1 Finger" : `${count} Finger`;
    }
    case "OVER":
      return watch.isMole(position, moment) ? "Maulwurf" : "ehrliche Haut";
    case "CARRYING":
      return pullWords[watch.findPull(position, moment)];
  }
}

const pullWords: Readonly<Record<Side, string>> = {
  [-1]: "zieht links",
  0: "schleppt nur",
  1: "zieht rechts",
};

/** The same in a few characters, right above the figure. */
export function describeTag(
  watch: MoleWatch,
  position: number,
  moment: Moment,
): string {
  if (watch.isMole(position, moment)) return "Maulwurf";
  const fingers = watch.countFingers(position, moment);
  if (fingers > 0) return "!".repeat(fingers);
  const pull = watch.findPull(position, moment);
  return pull === 0 ? "" : pull < 0 ? "←" : "→";
}
