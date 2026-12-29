import {
  type AlleyPaintersDetails,
  alleyPainters as rules,
  createAlleyMove,
  createAlleyPawns,
  findEmptySteps,
  findSmear,
} from "../../../shared/minigames/alley-painters.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { alleyPaintersDemo } from "./demo.ts";
import { createFlatAlleyPainters } from "./flat-picture.ts";
import { findNewSmear, PaintWatch } from "./paint-watch.ts";
import { createShareNote } from "./ShareNote.tsx";
import { createAlleyPaintersSounds } from "./sounds.ts";

/** For so many steps, it is news who paints for whom. */
const newsSteps = 1.2 * stepsPerSecond;

export const alleyPainters: Minigame = {
  title: "Gassenmaler",
  motto: "Lauf die Gasse voll",
  goal: "Wer am Ende die größte Fläche hat, gewinnt.",
  explanation:
    "Schubs mit vollem Eimer, und der andere malt kurz für dich. Danach muss dein Eimer erst wieder volllaufen.",
  demo: alleyPaintersDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen und malen" },
    { keys: "Umschalt oder J", meaning: "Eimer überkippen" },
  ],
  verdicts: { winner: "Hat die Gasse im Griff", others: "Nur Kleckse" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    const watch = new PaintWatch(details as AlleyPaintersDetails);
    return {
      move: createAlleyMove(figureCount),
      waitingPawns: createAlleyPawns(figureCount),
      sounds: createAlleyPaintersSounds(),
      CardNote: createShareNote(watch),
      join(own) {
        watch.own = own;
      },
      update: (news) => watch.update(news as AlleyPaintersDetails),
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, rules.lastStep - step) / stepsPerSecond),
        ),
        caption: "bis zum Regen",
      }),
      describePawn: (position, { pawns }) => describePawn(pawns[position]),
      readScore: (position) => ({
        value: watch.toldPercentOf(position),
        text: `${watch.percentOf(position).toLocaleString("de")} %`,
      }),
      findHappenings(moment, before) {
        watch.follow(moment);
        return findSplashes(moment, before);
      },
      findTarget: (own, moment) => findBareStones(watch, own, moment),
      tellNews,
      async loadScenery() {
        const { buildAlleyPaintersScenery, fieldOfView } =
          await import("../../scene/alley-painters/alley-painters-scenery.ts");
        return { build: buildAlleyPaintersScenery(watch), fieldOfView };
      },
      flatPicture: createFlatAlleyPainters(watch),
    };
  },
};

function describePawn(pawn: Pawn | undefined): string {
  if (findSmear(pawn)) return "malt für andere";
  return findEmptySteps(pawn) > 0 ? "Eimer leer" : "kleckert";
}

function findSplashes({ pawns }: Moment, before: Moment): Happening[] {
  return pawns.flatMap((pawn, position): Happening[] => {
    const by = findNewSmear(before.pawns[position], pawn);
    return by === undefined
      ? []
      : [{ kind: "HIT", position, by, text: "Platsch!" }];
  });
}

function tellNews({ pawns }: Moment, names: readonly string[]): string {
  const [latest] = pawns
    .flatMap((pawn, position) => {
      const smear = findSmear(pawn);
      const isNews = smear && smear.steps > rules.smearSteps - newsSteps;
      return isNews ? [{ position, ...smear }] : [];
    })
    .toSorted((one, other) => other.steps - one.steps);
  if (!latest) return "";
  return `${names[latest.position] ?? ""} malt für ${names[latest.by] ?? ""}`;
}

/** The closest larger piece of the alley that belongs to somebody else. */
function findBareStones(
  { floor }: PaintWatch,
  own: number,
  { pawns }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn) return undefined;
  const reach = 1.5;
  let best: { place: ScenePlace; rating: number } | undefined;
  for (let x = reach - floor.halfWidth; x < floor.halfWidth; x += reach) {
    for (let z = reach - floor.halfDepth; z < floor.halfDepth; z += reach) {
      const spots = [-0.6, 0, 0.6].flatMap((dx) =>
        [-0.6, 0, 0.6].map((dz) => floor.findCell(x + dx, z + dz)),
      );
      const others = spots.filter(
        (cell) => cell >= 0 && floor.colors[cell] !== own + 1,
      );
      const rating = others.length - Math.hypot(x - pawn.x, z - pawn.z);
      if (!best || rating > best.rating) best = { place: [x, 0, z], rating };
    }
  }
  return best?.place;
}
