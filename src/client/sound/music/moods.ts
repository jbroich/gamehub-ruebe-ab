import { alleyPainters } from "../../../shared/minigames/alley-painters.ts";
import { lastStep as hockeyEnds } from "../../../shared/minigames/barrel-hockey.ts";
import { bottleHunt } from "../../../shared/minigames/bottle-hunt.ts";
import { bulkyWaste } from "../../../shared/minigames/bulky-waste.ts";
import { lastStep as cleaverEnds } from "../../../shared/minigames/cleaver.ts";
import { cranePull } from "../../../shared/minigames/crane-pull.ts";
import { crateChain } from "../../../shared/minigames/crate-chain.ts";
import { lastStep as crateCrazeEnds } from "../../../shared/minigames/crate-craze.ts";
import { crosscut } from "../../../shared/minigames/crosscut.ts";
import { flySwatter } from "../../../shared/minigames/fly-swatter.ts";
import { floodlight } from "../../../shared/minigames/floodlight.ts";
import { forklift } from "../../../shared/minigames/forklift.ts";
import { lastStep as fryingPanEnds } from "../../../shared/minigames/frying-pan.ts";
import { lastStep as guardDogEnds } from "../../../shared/minigames/guard-dog.ts";
import { lastStep as hotPotatoEnds } from "../../../shared/minigames/hot-potato.ts";
import { juicePress } from "../../../shared/minigames/juice-press.ts";
import { lastStep as lastOrderEnds } from "../../../shared/minigames/last-order.ts";
import { loadingRamp } from "../../../shared/minigames/loading-ramp.ts";
import { nightWatchman } from "../../../shared/minigames/night-watchman.ts";
import { pickleJar } from "../../../shared/minigames/pickle-jar.ts";
import { undercover } from "../../../shared/minigames/undercover.ts";
import { lastStep as wreckingBallEnds } from "../../../shared/minigames/wrecking-ball.ts";
import type { ContestPhase } from "../../../shared/contest.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { FinaleMoment } from "../../minigames/finale/finale-moment.ts";
import type { MusicRequest } from "./band.ts";
import { brawl } from "./brawl.ts";
import { chase } from "./chase.ts";
import { musicFiles } from "./files.ts";
import {
  losing,
  losingDuel,
  winning,
  winningDuel,
  winningSeconds,
} from "./finale.ts";
import { kitchen } from "./kitchen.ts";
import { nerves } from "./nerves.ts";
import type { Piece } from "./piece.ts";
import { sneak } from "./sneak.ts";
import { work } from "./work.ts";

interface Mood {
  /** Nothing if everybody has to listen closely. */
  readonly piece: Piece | undefined;
  /** When it is over at the latest, in steps. Before that, it gets urgent. */
  readonly endsAt?: number;
}

/**
 * Music that only exists as a recording. Until its file is there, a similar piece
 * stands in for it.
 */
export const recorded = (
  name: string,
  standIn: Piece,
  files: ReadonlyMap<string, string> = musicFiles,
): Piece => (files.has(name) ? { ...standIn, name } : standIn);

/** Two in a ring, and everybody around it shouts. */
const ring = recorded("ring", brawl);
/** Orders, one after the other, and faster all the time. */
const drill = recorded("drill", kitchen);
/** Whatever slides. */
const frost = recorded("frost", chase);
/** Engines and too much speed. */
const road = recorded("road", chase);
/** Everybody cheats, and nobody says so. */
const deal = recorded("deal", kitchen);
/** Everything is wet, and everybody has fun. */
const flood = recorded("flood", work);
/** Something with teeth is behind you. */
const beast = recorded("beast", chase);
/** Heavy machines that do not stop for anybody. */
const doom = recorded("doom", brawl);

/**
 * What every minigame sounds like, by its name on the server. All of it is in one
 * place, because only next to each other it shows that no evening has the same
 * piece three times in a row.
 */
export const moods: Readonly<Record<string, Mood>> = {
  "black-ice": { piece: frost },
  foreman: { piece: chase },
  getaway: { piece: road },
  "guard-dog": { piece: beast, endsAt: guardDogEnds },
  "hot-potato": { piece: chase, endsAt: hotPotatoEnds },
  "rat-race": { piece: beast },
  sewer: { piece: chase },
  shredder: { piece: doom },
  "tray-ride": { piece: frost },

  counterfeit: { piece: deal },
  floodlight: { piece: sneak, endsAt: floodlight.duration },
  "night-watchman": { piece: sneak, endsAt: nightWatchman.duration },
  undercover: { piece: sneak, endsAt: undercover.duration },

  "barrel-hockey": { piece: frost, endsAt: hockeyEnds },
  "bulky-waste": { piece: brawl, endsAt: bulkyWaste.lastStep },
  cleaver: { piece: doom, endsAt: cleaverEnds },
  "frying-pan": { piece: brawl, endsAt: fryingPanEnds },
  "juice-press": { piece: doom, endsAt: juicePress.duration },
  "loading-ramp": { piece: road, endsAt: loadingRamp.lastStep },
  "pallet-sumo": { piece: ring },
  "potato-cannon": { piece: brawl },
  "wrecking-ball": { piece: doom, endsAt: wreckingBallEnds },

  "alley-painters": { piece: flood, endsAt: alleyPainters.lastStep },
  "crane-pull": { piece: work, endsAt: cranePull.duration },
  "crate-chain": { piece: work, endsAt: crateChain.gameSteps },
  "crate-craze": { piece: work, endsAt: crateCrazeEnds },
  crosscut: { piece: work, endsAt: crosscut.duration },
  forklift: { piece: work, endsAt: forklift.duration },
  "pipe-burst": { piece: flood },
  "scrap-magnet": { piece: work },

  "black-market": { piece: deal },
  "bottle-hunt": { piece: kitchen, endsAt: bottleHunt.lastStep },
  "fly-swatter": { piece: kitchen, endsAt: flySwatter.duration },
  "last-order": { piece: kitchen, endsAt: lastOrderEnds },
  "pickle-jar": { piece: kitchen, endsAt: pickleJar.lastStep },
  "rigged-scales": { piece: deal },
  stocktaking: { piece: deal },

  feint: { piece: ring },
  "kresse-says": { piece: drill },
  "onion-tears": { piece: nerves },
  peeler: { piece: nerves },
  "short-circuit": { piece: nerves },
  "wobbly-stack": { piece: nerves },

  // The dial, the bell and the planks: whoever misses them has lost.
  "market-bell": { piece: undefined },
  mole: { piece: undefined },
  "safe-cracker": { piece: undefined },
  // The sausages beat the time themselves, and they do not always keep it.
  "sausage-rope": { piece: undefined },
  // The crews sing on their own, and exactly to the beat.
  "smuggler-boat": { piece: undefined },
};

/** While somebody reads, it is there, but not more. */
const waitingVolume = 0.75;
/** Steps and blows have to stand out from it. */
const playingVolume = 0.9;

/**
 * Which music a minigame needs right now.
 * @param step How long it has been running, for whoever opens the page later.
 * @param isDecisive Whether it can be over any moment, as in the last round of a
 * duel. Nobody knows how long that takes, so it gets urgent at once.
 */
export function findMusic(
  game: string,
  phase: ContestPhase,
  step = 0,
  isDecisive = false,
): MusicRequest {
  const isInFront = true;
  // Everything stands still until the stage opens, and so does the band.
  if (phase === "RANKING") return { isInFront };
  const { piece, endsAt } = moods[game] ?? {};
  if (!piece) return { isInFront };
  if (phase !== "PLAYING") {
    return { isInFront, piece, volume: waitingVolume, isWaiting: true };
  }
  if (isDecisive) {
    return { isInFront, piece, volume: playingVolume, seconds: 0 };
  }
  return {
    isInFront,
    piece,
    volume: playingVolume,
    fromBar: 0,
    ...(endsAt !== undefined && {
      seconds: Math.max(0, endsAt - step) / stepsPerSecond,
    }),
  };
}

/**
 * What is played on the stage, from the moment in which it opens. Whoever goes on
 * early does not have to wait for the end of it.
 * @param own The position of the own pawn, or -1.
 */
export function findStageMusic(
  { groups, plan }: Pick<FinaleMoment, "groups" | "plan">,
  own: number,
): MusicRequest {
  const [winners = []] = groups;
  const isDraw = groups.length < 2;
  // Whoever only watches is happy for everybody.
  const isHappy = !isDraw && (own < 0 || winners.includes(own));
  const isShort = plan.seconds - plan.stageAt < winningSeconds;
  const [whole, duel] = isHappy ? [winning, winningDuel] : [losing, losingDuel];
  return { isInFront: true, piece: isShort ? duel : whole, fromBar: 0 };
}
