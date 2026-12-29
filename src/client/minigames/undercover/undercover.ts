import {
  createHiddenPawn,
  createUndercoverMove,
  indexOfBody,
  undercover as rules,
  type UndercoverDetails,
  type UndercoverSecret,
} from "../../../shared/minigames/undercover.ts";
import { idle, type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { undercoverDemo } from "./demo.ts";
import { createFlatUndercover } from "./flat-picture.ts";
import {
  countPoints,
  findUnmasking,
  listSeenBlows,
  slapSteps,
} from "./show.ts";
import { createUndercoverSounds } from "./sounds.ts";

export const undercover: Minigame = {
  title: "Untergetaucht",
  motto: "Lauf wie eine Kartoffel, hau wie ein Schurke",
  goal: "Finde die anderen in der Menge und hau ihnen eine rein.",
  demo: undercoverDemo,
  explanation:
    "Lauf wie die echten Kartoffeln, und klappert oben der Laden, bleib stehen wie sie. Wer eine echte haut, verliert einen Punkt und fliegt auf.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "schlendern" },
    { keys: "Leertaste", meaning: "zuhauen" },
  ],
  verdicts: { winner: "Nie gesehen", others: "Aufgeflogen" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount, privateDetails) {
    let known = details as UndercoverDetails;
    let secret = privateDetails as UndercoverSecret | undefined;
    let own = -1;
    const readDetails = () => known;
    const readSecret = () => (own >= 0 ? secret : undefined);
    return {
      move: createUndercoverMove(() => own, readDetails, readSecret),
      // Everybody is shown at the moment of the own body, or nobody could walk
      // among them. What the others do next is up to `move`.
      guessInput: () => idle,
      waitingPawns: Array.from({ length: figureCount }, (_, position) =>
        createHiddenPawn(position),
      ),
      join(position) {
        own = position;
      },
      update(news, privateNews) {
        known = news as UndercoverDetails;
        secret = privateNews as UndercoverSecret | undefined;
      },
      arrange: (pawns) => findOwnPawn(pawns, own, figureCount, readSecret()),
      readMeter({ step }) {
        const left = (rules.duration - step) / stepsPerSecond;
        return { value: formatTime(Math.ceil(Math.max(0, left))), caption: "" };
      },
      readScore: (position, { seenStep }) => ({
        value: countPoints(known, position, seenStep),
      }),
      findHappenings: (moment, before) => findHappenings(known, moment, before),
      describePawn: (position, moment) => describePawn(known, position, moment),
      tellNews: ({ seenStep }, names) => tellNews(known, seenStep, names),
      async loadScenery() {
        const { buildUndercoverScenery, fieldOfView } =
          await import("../../scene/undercover/undercover-scenery.ts");
        return {
          build: buildUndercoverScenery(readDetails, readSecret),
          fieldOfView,
        };
      },
      flatPicture: createFlatUndercover(readDetails, readSecret),
      sounds: createUndercoverSounds(readDetails),
    };
  },
};

/**
 * On the own page, and only there, the own pawn is where the own body is. So the
 * ring, the arrow and "Du" are where the player has to look.
 */
function findOwnPawn(
  pawns: readonly Pawn[],
  own: number,
  figureCount: number,
  secret: UndercoverSecret | undefined,
): readonly Pawn[] {
  const body = secret && pawns[indexOfBody(secret.body, figureCount)];
  if (!body) return pawns;
  return pawns.map((pawn, position) =>
    position === own
      ? { ...body, staggerSteps: pawn.staggerSteps, facingX: 0, facingZ: 1 }
      : pawn,
  );
}

function findHappenings(
  details: UndercoverDetails,
  { seenStep, pawns }: Moment,
  { seenStep: seenBefore }: Moment,
): Happening[] {
  const isNew = (step: number) => step > seenBefore && step <= seenStep;
  const placeOf = (body: number) => {
    const { x = 0, z = 0 } =
      pawns[indexOfBody(body, details.figureCount)] ?? {};
    return [x, 1, z] as const;
  };
  return details.blows.flatMap(({ step, by, body, victim }): Happening[] => {
    if (victim !== undefined) {
      if (!isNew(step)) return [];
      const at = placeOf(body);
      return [{ kind: "HIT", position: victim, at, text: "Erwischt!" }];
    }
    if (isNew(step)) return [{ kind: "LOSE", position: by, text: "Daneben!" }];
    return slapSteps.some((slap) => isNew(step + slap))
      ? [{ kind: "HIT", position: by }]
      : [];
  });
}

function describePawn(
  details: UndercoverDetails,
  position: number,
  { phase, seenStep }: Moment,
): string {
  if (phase === "EXPLAINING") return "zieht sich um";
  if (phase === "RANKING") {
    const points = countPoints(details, position, seenStep);
    return Math.abs(points) === 1 ? `${points} Punkt` : `${points} Punkte`;
  }
  const isUnmasked = findUnmasking(details, position, seenStep) !== undefined;
  return isUnmasked ? "aufgeflogen" : "untergetaucht";
}

const newsSteps = 2.2 * stepsPerSecond;

export function tellNews(
  details: UndercoverDetails,
  seenStep: number,
  names: readonly string[],
): string {
  if (seenStep >= rules.duration) return "Masken runter!";
  const blow = listSeenBlows(details, seenStep).at(-1);
  if (!blow || seenStep > blow.step + newsSteps) return "";
  const by = names[blow.by] ?? "";
  return blow.victim === undefined
    ? `${by} haut eine echte Kartoffel!`
    : `${by} erwischt ${names[blow.victim] ?? ""}!`;
}
