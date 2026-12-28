import {
  countHits,
  countViewers,
  type MolePrivateDetails,
  type PassedGate,
  type Side,
  type Verdict,
} from "../../../shared/minigames/mole.ts";
import { countSmallerTeam } from "../../../shared/minigames/teams.ts";
import type { Moment } from "../moment.ts";
import type { Mark, MoleWatch } from "./mole-watch.ts";

const list = new Intl.ListFormat("de");
const sideWords: Readonly<Record<Side, string>> = {
  [-1]: "Links",
  0: "",
  1: "Rechts",
};

const otherSide = (side: Side): Side => (side === 1 ? -1 : 1);
const lower = (side: Side) => sideWords[side].toLowerCase();

export interface Role {
  /** In one word, and as large as the picture allows. */
  readonly name: string;
  readonly task: string;
}

/**
 * Both cards look the same and say about as much. Whoever sits next to a mole has
 * to read them, a glance is not enough.
 */
export function describeRole(
  { isMole, partners }: MolePrivateDetails,
  names: readonly string[],
): Role {
  if (!isMole) return { name: "Ehrlich", task: "Bring den Tresor heil durch" };
  const [partner] = partners;
  const other = partner === undefined ? undefined : names[partner];
  return {
    name: "Maulwurf",
    task: other
      ? `Zusammen mit ${other}: Lasst ihn krachen`
      : "Lass den Tresor krachen",
  };
}

/** What it says as long as the key for it is held. */
export function writeNote(
  { isMole, partners }: MolePrivateDetails,
  insight: Side,
  names: readonly string[],
): string {
  if (!isMole) return "Du bist ehrlich. Zieh den Tresor auf die gute Seite!";
  const [partner] = partners;
  const other = partner === undefined ? undefined : names[partner];
  const self = other ? `Maulwurf mit ${other}.` : "Du bist der Maulwurf.";
  return insight === 0
    ? `${self} Bring den Tresor zum Krachen!`
    : `${self} ${sideWords[insight]} ist morsch, da soll er hin!`;
}

/**
 * What to do now, for whoever knows and for whoever does not.
 * @param figureCount Missing for practice, when everybody knows.
 */
export function adviseViewer(side: Side, figureCount?: number): string {
  const start =
    figureCount === undefined
      ? "Alle sehen es"
      : countViewers(figureCount) === 1
        ? "Nur du siehst es"
        : "Du siehst es";
  const [bad, good] = [lower(side), lower(otherSide(side))];
  return `${start}: ${bad} morsch. Zieh nach ${good}!`;
}

export function adviseFollower(figureCount: number): string {
  const count = countViewers(figureCount);
  const who =
    count === 1 ? "Einer kennt" : `${numerals[count] ?? count} kennen`;
  return `${who} die gute Seite. Wem glaubst du?`;
}

const numerals: Readonly<Record<number, string>> = { 2: "Zwei", 3: "Drei" };

/** While the safe stands on the planks, there is nothing to do but to watch. */
export function adviseWitness(
  latest: PassedGate | undefined,
  isPractice: boolean,
): string {
  if (!latest) return "Der Tresor steht drauf. Hält der Boden?";
  if (isPractice) return "Nur der Tresor bricht ein, ihr nie. Jetzt zählt es!";
  return latest.pulls.includes(latest.rotten)
    ? "Merk dir, wer zur morschen Seite gezogen hat!"
    : "Keiner hat falsch gezogen. Und weiter!";
}

export interface Advice {
  /** What it is about, for the looks of the line. */
  readonly kind: "NOTE" | "KNOW" | "TRUST" | "WATCH" | "NEWS";
  /** The rotten side, for whoever may know it. */
  readonly rotten: Side;
  readonly text: string;
}

/**
 * The one line that always says what this player should do now. Unless the key for
 * the own note is down, it is the same for a mole as for everybody else.
 */
export function advise(
  watch: MoleWatch,
  moment: Moment,
  names: readonly string[],
): Advice {
  const { privateDetails } = watch;
  const say = (kind: Advice["kind"], text: string, rotten: Side = 0) => ({
    kind,
    rotten,
    text,
  });
  if (watch.isNoteOpen(moment) && privateDetails) {
    const insight = watch.findInsight(moment);
    return say("NOTE", writeNote(privateDetails, insight, names));
  }
  if (watch.findStage(moment) === "SHOCKED") {
    return say("NEWS", "Tresor weg! Gleich zeigt jeder auf einen.");
  }
  if (!watch.isChoosing(moment)) {
    const latest = watch.findLatest(moment);
    const wasPractice = watch.findGates(moment).length === 1;
    const text = adviseWitness(latest, wasPractice);
    return say(latest ? "NEWS" : "WATCH", text);
  }
  const side = watch.findCrack(moment)?.side ?? 0;
  if (side === 0) return say("TRUST", adviseFollower(names.length));
  const isPublic = watch.isPractice(moment);
  return say(
    "KNOW",
    adviseViewer(side, isPublic ? undefined : names.length),
    side,
  );
}

/** Everybody saw who pulled, but nobody remembers it for long. */
export function describeGate(
  { rotten, pulls }: PassedGate,
  names: readonly string[],
): string {
  const culprits = names.filter((_, position) => pulls[position] === rotten);
  const place = `${sideWords[rotten]} war morsch.`;
  if (culprits.length === 0) return `${place} Da wollte keiner hin.`;
  if (culprits.length === names.length) return `${place} Und alle zogen hin.`;
  // Everybody can see who it was, and there is no room for that many names.
  if (culprits.length > 3) return `${place} ${culprits.length} zogen dahin.`;
  const verb = culprits.length === 1 ? "zog" : "zogen";
  return `${place} Dahin ${verb} ${list.format(culprits)}.`;
}

/** The rule that nobody finds out by looking. */
export const practiceNews = "Zum Üben: Nur unter dem Tresor bricht der Boden";

/** Right before everybody finds out. */
export function announceReveal(
  hasArrived: boolean,
  figureCount: number,
): string {
  const question =
    countSmallerTeam(figureCount) === 1
      ? "Und der Maulwurf ist …"
      : "Und die Maulwürfe sind …";
  return hasArrived ? `Tresor heil durch! ${question}` : question;
}

export function describeVerdict(
  { moles, accused, hasCrewWon }: Verdict,
  names: readonly string[],
): string {
  const culprits = list.format(moles.map((position) => names[position] ?? ""));
  const isAlone = moles.length === 1;
  const truth = `${culprits} ${isAlone ? "ist der Maulwurf" : "sind die Maulwürfe"}.`;
  if (accused.length === 0) return `Tresor heil durch! ${truth}`;
  if (hasCrewWon) return `Erwischt! ${truth}`;
  const hits = countHits(accused, moles);
  return `${truth} ${hits === 0 ? "Keiner lag" : hits === 1 ? "Nur einer lag" : `Nur ${hits} lagen`} richtig.`;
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
    case "SUSPENSE":
      return "schwitzt";
    case "ACCUSING": {
      const count = watch.countFingers(position, moment);
      if (count === 0) return "kein Finger";
      return count === 1 ? "1 Finger" : `${count} Finger`;
    }
    case "OVER":
      return watch.isMole(position, moment) ? "Maulwurf" : "ehrliche Haut";
    case "CARRYING":
      // Later on, the signs on the card say it better.
      return watch.listMarks(position, moment).length > 0 ? "" : "reine Weste";
  }
}

const countWords: Readonly<Record<number, string>> = {
  1: "einmal",
  2: "zweimal",
  3: "dreimal",
};

/** The evidence in words. The same is on the card as a row of signs. */
export function describeMarks(marks: readonly Mark[]): string {
  const count = marks.filter((mark) => mark === "WRONG").length;
  return count === 0 ? "nie falsch" : `${countWords[count] ?? count} falsch`;
}

/** Solid ones, and never as an emoji, which would have colors of its own. */
export const arrows: Readonly<Record<Side, string>> = {
  [-1]: "◀\uFE0E",
  0: "",
  1: "▶\uFE0E",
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
  if (watch.findFreshMark(position, moment) === "WRONG") return "X";
  const pull = watch.findPull(position, moment);
  return arrows[pull];
}
