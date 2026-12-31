import type { CarriedGag, GagKind } from "../../shared/gags.ts";
import { gagFields } from "../../shared/minigames/gag-fields.ts";
import {
  type GagDrop,
  moveInRain,
  readGags,
} from "../../shared/minigames/gag-rain.ts";
import * as effects from "../sound/effects/gags.ts";
import type { SoundDesign } from "../sound/design.ts";
import { hasPassed, type MinigameSounds } from "../sound/minigame-sounds.ts";
import { panOf } from "../sound/speaker.ts";
import type { BuildScenery } from "../scene/minigame/minigame-scene.ts";
import { drawGagsOnTop } from "./frame/flat-gags.ts";
import type { Happening, Minigame, MinigameRound } from "./minigame.ts";
import type { Moment } from "./moment.ts";

/** What flies up as soon as somebody has it. */
const names: Readonly<Record<GagKind, string>> = {
  GLOVE: "Boxhandschuh!",
  BUCKET: "Eimer!",
  BEANS: "Bohnen!",
  CHILI: "Chili!",
  MANURE: "Dünger!",
};
/** What is on the card, as long as somebody has it in their hands. */
const plans: Readonly<Record<GagKind, string>> = {
  GLOVE: "Schubsen: Fernschlag",
  BUCKET: "Schubsen: Eimer drauf",
  BEANS: "Schubsen: Pupsen",
  CHILI: "",
  MANURE: "",
};
/** And what it does to them. */
const states: Readonly<Record<GagKind, string>> = {
  GLOVE: "haut zu",
  BUCKET: "links ist rechts",
  BEANS: "war das nicht",
  CHILI: "Mund brennt",
  MANURE: "riesig",
};
const useSounds: Readonly<Record<GagKind, SoundDesign>> = {
  GLOVE: effects.gloveShoots,
  BUCKET: effects.bucketClangs,
  BEANS: effects.beansGoOff,
  CHILI: effects.chiliBurns,
  MANURE: effects.giantGrows,
};

/** Whatever somebody picks up, they use it with the same key. */
const shoveKeys = "Umschalt oder J";

/** Lets it rain gags on this page, if the server does so in this game. */
export function letGagsRain(id: string, game: Minigame): Minigame {
  if (!(id in gagFields)) return game;
  return {
    ...game,
    keys: game.keys.map(({ meaning, ...key }) => ({
      ...key,
      meaning: key.keys === shoveKeys ? `${meaning} + Kram` : meaning,
    })),
    start(details, figureCount, privateDetails) {
      const round = game.start(details, figureCount, privateDetails);
      return addGags(round, readGags(details));
    },
  };
}

function addGags(
  round: MinigameRound,
  first: readonly GagDrop[],
): MinigameRound {
  let drops = first;
  const readDrops = () => drops;
  return {
    ...round,
    move: moveInRain(round.move, readDrops),
    update(details, privateDetails) {
      drops = readGags(details);
      round.update(details, privateDetails);
    },
    describePawn: (position, moment) =>
      describeGag(moment.pawns[position]?.gag) ??
      round.describePawn(position, moment),
    findHappenings: (moment, before) => [
      ...(round.findHappenings?.(moment, before) ?? []),
      ...findGagNews(moment, before),
      ...findFirstGag(drops, moment, before),
    ],
    async loadScenery() {
      const [plan, { GagView }] = await Promise.all([
        round.loadScenery(),
        import("../scene/minigame/gag-view.ts"),
      ]);
      const build: BuildScenery = (workshop) => {
        const scenery = plan.build(workshop);
        const view = new GagView(workshop);
        return {
          ...scenery,
          objects: [...scenery.objects, view.object],
          advance(moment, seconds, isCalm) {
            scenery.advance(moment, seconds, isCalm);
            view.advance(drops, moment, seconds);
          },
          dress(figure, position, moment) {
            scenery.dress?.(figure, position, moment);
            const raised = scenery.raiseTag?.(position, moment) ?? 0;
            view.dress(figure, position, moment, raised);
          },
          raiseTag: (position, moment) =>
            (scenery.raiseTag?.(position, moment) ?? 0) +
            (view.sizeOf(position) - 1) * 1.1 +
            (wearsSomething(moment.pawns[position]?.gag) ? 0.3 : 0),
        };
      };
      return { ...plan, build };
    },
    flatPicture: drawGagsOnTop(round.flatPicture, readDrops),
    sounds: addGagSounds(round.sounds, readDrops),
  };
}

/** Whether something is above the head that the name must not cover. */
function wearsSomething(gag: CarriedGag | undefined): boolean {
  if (!gag) return false;
  return (
    gag.kind === "BUCKET" ||
    (gag.stepsLeft === undefined && gag.kind !== "GLOVE")
  );
}

function describeGag(gag: CarriedGag | undefined): string | undefined {
  if (!gag) return undefined;
  return gag.stepsLeft === undefined ? plans[gag.kind] : states[gag.kind];
}

/** Whether somebody has just begun to use it or to suffer from it. */
function hasBegun(
  gag: CarriedGag | undefined,
  before: CarriedGag | undefined,
): boolean {
  return (
    gag?.stepsLeft !== undefined &&
    (before?.id !== gag.id || before.stepsLeft === undefined)
  );
}

function findGagNews(moment: Moment, before: Moment): Happening[] {
  return moment.pawns.flatMap(({ gag, shovedBy }, position): Happening[] => {
    const last = before.pawns[position]?.gag;
    if (!gag) return [];
    if (hasBegun(gag, last) && gag.kind === "BUCKET") {
      const by = shovedBy !== undefined && { by: shovedBy };
      return [{ kind: "HIT", position, ...by, text: "Alles verkehrt!" }];
    }
    if (hasBegun(gag, last) && gag.kind === "BEANS") {
      return [{ kind: "TAKE", position, text: "Pfffrrrt!" }];
    }
    return gag.id === last?.id
      ? []
      : [{ kind: "TAKE", position, text: names[gag.kind] }];
  });
}

/** Everybody has to hear once that this is worth something. */
function findFirstGag(
  drops: readonly GagDrop[],
  { step }: Moment,
  before: Moment,
): Happening[] {
  const first = drops.find(({ id }) => id === 0);
  if (!first || !hasPassed(first.landsAt, before.step, step)) return [];
  const at = [first.x, 1, first.z] as const;
  return [{ kind: "WARN", at, text: "Kram! Wer holt ihn?" }];
}

function addGagSounds(
  sounds: MinigameSounds | undefined,
  readDrops: () => readonly GagDrop[],
): MinigameSounds {
  return {
    ...sounds,
    designs: [...(sounds?.designs ?? []), ...Object.values(effects)],
    play(speaker, change) {
      sounds?.play(speaker, change);
      const { now, before, own } = change;
      if (now.phase !== "PLAYING") return;
      for (const { x, landsAt } of readDrops()) {
        if (hasPassed(landsAt, before.step, now.step)) {
          speaker.play(effects.gagLands, { pan: panOf(x, 8) });
        }
      }
      for (const [position, { gag, x }] of now.pawns.entries()) {
        if (!gag || !hasBegun(gag, before.pawns[position]?.gag)) continue;
        const volume = position === own || own < 0 ? 1 : 0.7;
        speaker.play(useSounds[gag.kind], { pan: panOf(x, 8), volume });
      }
    },
  };
}
