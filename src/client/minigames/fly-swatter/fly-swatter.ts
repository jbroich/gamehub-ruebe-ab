import { insects, isSitting } from "../../../shared/minigames/cake-guests.ts";
import {
  Cake,
  countPoints,
  createSwatters,
  findWay,
  flySwatter as rules,
  type FlySwatterDetails,
  type Kill,
  readSwatter,
} from "../../../shared/minigames/fly-swatter.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { flySwatterDemo } from "./demo.ts";
import { createFlatFlySwatter } from "./flat-picture.ts";
import { createFlySwatterSounds } from "./sounds.ts";

export const flySwatter: Minigame = {
  title: "Fliegenklatsche",
  motto: "Rette die Torte. Oder was davon übrig ist",
  goal: "Erwische die meisten Fliegen!",
  demo: flySwatterDemo,
  explanation:
    "Fliege 1 Punkt, dicker Brummer 3. Die gestreifte Wespe sticht, also Finger weg.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Klatsche bewegen" },
    { keys: "Leertaste", meaning: "Zuschlagen" },
  ],
  verdicts: { winner: "Schrecken aller Fliegen", others: "Riecht nach Torte" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    const cake = new Cake(details as FlySwatterDetails);
    /** The page may only watch, and then it sees everybody late. */
    let own = -1;
    const stepOf = (position: number, { step, seenStep }: Moment) =>
      position === own ? step : seenStep;
    return {
      move: cake.move,
      waitingPawns: createSwatters(figureCount),
      join: (position) => {
        own = position;
      },
      update: (news) => {
        cake.details = news as FlySwatterDetails;
      },
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, rules.duration - step) / stepsPerSecond),
        ),
        caption: "bis die Torte weg ist",
      }),
      readScore: (position, moment) => ({
        value: countPoints(cake.details, position, stepOf(position, moment)),
      }),
      findHappenings(moment, before) {
        // Comes by in every frame, so the next strike hits what is to be seen.
        cake.delay = Math.max(0, moment.step - moment.seenStep);
        const stepsOf = (by: number) =>
          [stepOf(by, before), stepOf(by, moment)] as const;
        return [
          ...findBluebottles(cake.details.kills, stepsOf),
          ...findOutcomes(moment, before),
        ];
      },
      findTarget: (position, moment) => findFly(cake, position, moment),
      describePawn,
      tellNews: ({ phase, step }) =>
        phase === "PLAYING" &&
        step > rules.swarmFrom &&
        step < rules.swarmFrom + 90
          ? "Der ganze Schwarm kommt!"
          : "",
      async loadScenery() {
        const { buildFlySwatterScenery, fieldOfView } =
          await import("../../scene/fly-swatter/fly-swatter-scenery.ts");
        return { build: buildFlySwatterScenery(cake), fieldOfView };
      },
      flatPicture: createFlatFlySwatter(cake),
      sounds: createFlySwatterSounds(cake),
    };
  },
};

function describePawn(position: number, { pawns, phase }: Moment): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "EXPLAINING") return "wetzt die Klatsche";
  const { strike, outcome, swollen, cream } = readSwatter(pawn);
  if (swollen > 0 || outcome === "STUNG") return "Hand wie ein Ballon";
  if (outcome === "MISS") return "steckt in der Sahne";
  if (outcome === "BLOCKED") return "kommt sich in die Quere";
  if (cream > 0) return "Sahne im Auge";
  if (strike > 0) return "schlägt zu";
  return "lauert";
}

/** Whatever is worth more than a fly gets a word of its own. */
function findBluebottles(
  kills: readonly Kill[],
  stepsOf: (by: number) => readonly [from: number, to: number],
): Happening[] {
  return kills.flatMap(({ kind, by, step, x, z }): Happening[] => {
    const [from, to] = stepsOf(by);
    if (kind !== "BLUEBOTTLE" || step <= from || step > to) return [];
    return [{ kind: "TAKE", position: by, at: [x, 0.7, z], text: "Brummer!" }];
  });
}

function findOutcomes({ pawns }: Moment, before: Moment): Happening[] {
  return pawns.flatMap((pawn, position): Happening[] => {
    const last = before.pawns[position];
    const { outcome } = readSwatter(pawn);
    if (!last || !outcome || readSwatter(last).outcome === outcome) return [];
    const at = [pawn.x, 0.6, pawn.z] as const;
    switch (outcome) {
      case "STUNG":
        return [{ kind: "HIT", position, text: "Stich!" }];
      case "MISS":
        return [{ kind: "LOSE", position, at, text: "Platsch!" }];
      case "BLOCKED":
        return [{ kind: "HIT", position, at, text: "Klack!" }];
      case "HIT":
        return [];
    }
  });
}

/** The closest one without a wasp next to it. */
function findFly(
  { details }: Cake,
  own: number,
  { pawns, seenStep }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn) return undefined;
  const sitting = details.insects.filter((one) => isSitting(one, seenStep));
  const wasps = sitting.filter(({ kind }) => kind === "WASP");
  const [goal] = sitting
    .filter(({ kind }) => insects[kind].points > 0)
    .filter((one) =>
      wasps.every((wasp) => findWay(wasp, one) > rules.reach + 0.4),
    )
    .toSorted((one, other) => findWay(pawn, one) - findWay(pawn, other));
  return goal && [goal.x, 0.35, goal.z];
}
