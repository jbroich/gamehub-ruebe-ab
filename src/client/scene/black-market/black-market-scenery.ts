import { Group, MathUtils, Vector3 } from "three";
import {
  createBlackMarketPawns,
  type Good,
  sumUp,
} from "../../../shared/minigames/black-market.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import {
  dropSeconds,
  findProfit,
  type MarketWatch,
  outSecondsOf,
  type Scene,
  totalSecondsOf,
} from "../../minigames/black-market/market-watch.ts";
import type { SceneryPlan } from "../../minigames/minigame.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Action } from "../figures/animation.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type { Scenery, Workshop } from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { type CrateState, SaleCrate } from "./crate.ts";
import { buildDock } from "./dock.ts";
import { crateSize, crateTopY, crateZ, hookRestY } from "./measures.ts";
import { Puffs } from "./puffs.ts";
import { type Payment, Toads } from "./toads.ts";
import { type WarePlace, Wares } from "./wares.ts";

const { clamp, lerp, smoothstep } = MathUtils;

const fieldOfView = 32;

/** The crate above everybody, and below them room for the cards out of it. */
function createGameShot(figureCount: number): Shot {
  const distance = figureCount > 4 ? 10.6 : 9.7;
  return { position: [0, 2.7, distance], target: [0, 1.12, 0] };
}
/** The explanation covers the left side, so everybody is on the right. */
function createIntroShot(figureCount: number): Shot {
  const share = figureCount > 4 ? 1.2 : 1;
  return {
    position: [-1.5 * share, 2.5, 11.6 * share],
    target: [-2.1 * share, 1.35, 0],
  };
}

/** Until a crate that has come down stands still. */
const settleSeconds = 0.9;
/** So long, everybody sees that somebody has handed in a bid. */
const handUpSeconds = 0.75;
/** After the total is known, the goods go to whoever has paid, */
const handOverSeconds = { from: 1.2, to: 1.6 } as const;
/** and the empty crate disappears where it came from. */
const leaveSeconds = { from: 1.4, to: 1.85 } as const;
/** Between two things next to each other above the crate. */
const wareGap = 0.6;
const flyOutSeconds = 0.24;

/** Schwarzmarkt: a dock, a crate on a hook, and a dealer without a name. */
export function createBlackMarketPlan(
  watch: MarketWatch,
  figureCount: number,
): SceneryPlan {
  return {
    build: (workshop) => createScenery(workshop, watch, figureCount),
    fieldOfView,
  };
}

function createScenery(
  { baker, materials, camera }: Workshop,
  watch: MarketWatch,
  figureCount: number,
): Scenery {
  const pawns = createBlackMarketPawns(figureCount);
  const gameShot = createGameShot(figureCount);
  const places = pawns.map(({ x, z }) => ({ x, z }));
  const yard = new Group();
  buildDock(yard);
  const pieces = new Pieces();
  const crate = new SaleCrate(pieces);
  const wares = new Wares(pieces);
  const puffs = new Puffs(pieces);
  pieces.bake(baker, materials);
  // Everybody can get rich, so there are more coins than anything else.
  const money = new Pieces();
  const toads = new Toads(money, places);
  money.bake(baker, materials);
  let time = 0;
  /** Since when the page knows that somebody is done, by position. */
  const doneSince = places.map((): number | undefined => undefined);
  let shakenBy = "";

  function shakeOnce(reason: string, strength: number): void {
    if (reason === shakenBy) return;
    shakenBy = reason;
    camera.shake(strength);
  }

  return {
    objects: [
      materials.createGroup(baker.bake(yard)),
      pieces.object,
      money.object,
    ],
    framing: { center: new Vector3(0, 0.6, 0), extent: 9, lineScale: 1.1 },

    shotFor({ phase, winners }) {
      if (phase === "EXPLAINING") {
        return { ...createIntroShot(figureCount), pace: 3 };
      }
      const winner = places[winners[0] ?? -1]?.x;
      if (phase !== "RANKING" || winner === undefined) {
        return { ...gameShot, pace: 2.8 };
      }
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [winner - 0.5, 1.6, 7],
        target: [winner - 1, 0.95, 0.9],
        pace: 3,
      };
    },

    direct(figure, position, moment) {
      if (moment.phase === "RANKING") return false;
      const { x = 0, z = 0 } = pawns[position] ?? {};
      figure.position.set(x, 0, z);
      // The crate is behind them, but nobody turns away from the camera.
      figure.heading = -0.16 * x;
      figure.speed = 0;
      figure.course = Math.PI;
      const scene = watch.findScene(moment);
      if (scene) {
        const { action, seconds } = findReaction(scene, position);
        figure.perform(action, seconds);
        return true;
      }
      const hasBid = watch.isDone(position, moment);
      doneSince[position] = hasBid ? (doneSince[position] ?? time) : undefined;
      const seconds = time - (doneSince[position] ?? -Infinity);
      const isHandUp = moment.phase === "PLAYING" && seconds < handUpSeconds;
      figure.perform(isHandUp ? "FEINT" : "STAND");
      return true;
    },

    advance(moment, seconds, isCalm) {
      time += seconds;
      const scene = watch.findScene(moment);
      const sway = isCalm ? 0 : 0.012 * Math.sin(time * 1.7);
      const state = scene
        ? findSoldCrate(scene, sway)
        : findNextCrate(watch, moment, isCalm ? 0 : time);
      crate.show(state);
      wares.show(
        scene
          ? placeSold(scene, places)
          : placeShown(watch.findShown(moment) ?? sample(moment), state, time),
      );
      toads.showPiles(watch.readPurses(moment));
      toads.showPayment(scene && findPayment(scene));
      const bombSeconds = scene && findBomb(scene);
      puffs.show(isCalm ? undefined : bombSeconds);
      if (bombSeconds !== undefined && bombSeconds >= 0) {
        shakeOnce(`bomb ${scene?.sale.step}`, 0.07);
      }
      const isPlaying = moment.phase === "PLAYING" && !scene;
      const landed = moment.seenStep - watch.details.comesAt;
      if (isPlaying && landed >= dropSeconds * stepsPerSecond && landed < 30) {
        shakeOnce(`crate ${watch.details.log.length}`, 0.05);
      }
    },
  };
}

/** Where somebody stands. */
interface Place {
  readonly x: number;
  readonly z: number;
}

/** While it is explained, something harmless looks out of the crate. */
function sample({ phase }: Moment): readonly Good[] {
  return phase === "EXPLAINING" ? ["GOLD"] : [];
}

function findNextCrate(
  watch: MarketWatch,
  moment: Moment,
  time: number,
): CrateState | undefined {
  const { details } = watch;
  const { phase, seenStep } = moment;
  if (phase === "EXPLAINING") {
    const height = 0.32 + 0.03 * Math.sin(time * 1.3);
    const hookHeight = crateTopY + height + 0.05;
    return { height, hookHeight, sway: 0.05 * Math.sin(time * 1.1) };
  }
  if (phase === "PLAYING" && watch.findPendingSale(moment)) {
    return { height: 0, hookHeight: hookRestY, sway: 0 };
  }
  const seconds = (seenStep - details.comesAt) / stepsPerSecond;
  if (phase !== "PLAYING" || !details.shown || seconds < 0) return undefined;
  const fall = clamp(seconds / dropSeconds, 0, 1);
  const top = hookRestY - crateTopY;
  const height =
    fall < 1
      ? top * (1 - fall * fall)
      : 0.13 * bounce((seconds - dropSeconds) / 0.3);
  // The hook lets go and hurries away.
  const away = smoothstep(seconds, dropSeconds, settleSeconds);
  const hookHeight = lerp(crateTopY + height + 0.05, hookRestY, away);
  const sway = 0.05 * bounce(seconds - dropSeconds);
  return { height, hookHeight, sway, shine: watch.findShine(moment) };
}

/** Up and down again once, between 0 and 1. */
function bounce(share: number): number {
  return share <= 0 || share >= 1 ? 0 : 4 * share * (1 - share);
}

function findSoldCrate(
  { sale, seconds }: Scene,
  sway: number,
): CrateState | undefined {
  const leaving = totalSecondsOf(sale) + leaveSeconds.from;
  const gone = totalSecondsOf(sale) + leaveSeconds.to;
  if (seconds >= gone) return undefined;
  const share = clamp((seconds - leaving) / (gone - leaving), 0, 1);
  const height = (hookRestY - crateTopY) * share * share;
  const arriving = smoothstep(seconds, leaving - 0.45, leaving);
  const grip = crateTopY + height + 0.05;
  const secondsOpen = seconds - outSecondsOf(0);
  return {
    height,
    hookHeight: lerp(hookRestY, grip, arriving),
    sway: share > 0 ? 3 * sway : 0,
    ...(secondsOpen >= 0 && { secondsOpen }),
  };
}

/** Sticks out at the top, for everybody to see. */
function placeShown(
  goods: readonly Good[],
  state: CrateState | undefined,
  time: number,
): WarePlace[] {
  if (!state) return [];
  return goods.map((good, index) => ({
    good,
    position: [
      (index - (goods.length - 1) / 2) * 0.56,
      crateTopY + state.height + 0.16,
      crateZ + 0.05,
    ],
    turn: 0.12 * Math.sin(time * 1.4 + index),
    tilt: 0.16 - index * 0.34,
    size: 1.1,
  }));
}

/** One thing after the other comes out and lines up above the crate. */
function placeSold({ sale, seconds }: Scene, places: readonly Place[]) {
  const { shown, hidden, buyer } = sale;
  const all = [...shown, ...hidden];
  const total = totalSecondsOf(sale);
  const from = total + handOverSeconds.from;
  const handedOver = smoothstep(seconds, from, total + handOverSeconds.to);
  const lined = smoothstep(seconds, outSecondsOf(0) - 0.1, outSecondsOf(0.6));
  return all.flatMap((good, index): WarePlace[] => {
    const isShown = index < shown.length;
    const outAt = isShown ? 0 : outSecondsOf(index - shown.length);
    if (seconds < outAt || handedOver === 1) return [];
    const share = isShown
      ? lined
      : smoothstep(seconds - outAt, 0, flyOutSeconds);
    const lineX = (index - (all.length - 1) / 2) * wareGap;
    const startX = isShown ? (index - (shown.length - 1) / 2) * 0.56 : 0;
    const startY = isShown ? crateTopY + 0.16 : crateTopY - crateSize * 0.6;
    const lineY = crateTopY + 0.3;
    const hop = 0.4 * bounce(share);
    // Nobody wants it, so it goes where it came from.
    const goal = places[buyer ?? -1] ?? { x: 0, z: crateZ };
    const goalY = buyer === undefined ? crateTopY - 0.6 : 0.75;
    const x = lerp(startX, lineX, share);
    const y = lerp(startY, lineY, share) + hop;
    const rising = 0.7 * bounce(handedOver);
    return [
      {
        good,
        position: [
          lerp(x, goal.x, handedOver),
          lerp(y, goalY, handedOver) + rising,
          lerp(crateZ + 0.35, goal.z, handedOver),
        ],
        turn: isShown ? 0 : (1 - share) * 4,
        tilt: 0.05 * Math.sin(seconds * 9 + index),
        size: lerp(isShown ? 1.1 : 0.5, 1.1, share) * (1 - 0.75 * handedOver),
      },
    ];
  });
}

/** First the price goes to the dealer, then the goods turn into money. */
function findPayment({ sale, seconds }: Scene): Payment | undefined {
  const { buyer } = sale;
  if (buyer === undefined) return undefined;
  const total = totalSecondsOf(sale);
  if (seconds >= total) {
    const worth = sumUp(sale);
    const isComingBack = worth > 0;
    const count = Math.abs(worth);
    const since = seconds - total;
    return { position: buyer, count, seconds: since, isComingBack };
  }
  const paidAt = outSecondsOf(0);
  if (seconds < paidAt) return undefined;
  const count = sale.bids[buyer] ?? 0;
  const since = seconds - paidAt;
  return { position: buyer, count, seconds: since, isComingBack: false };
}

/** Since when it stinks. */
function findBomb({ sale, seconds }: Scene): number | undefined {
  const index = sale.hidden.indexOf("STINK_BOMB");
  if (index >= 0) return seconds - outSecondsOf(index);
  // Whoever could see it coming should not be surprised, but it still stinks.
  return sale.shown.includes("STINK_BOMB")
    ? seconds - totalSecondsOf(sale)
    : undefined;
}

/** What somebody thinks about a sale, as far as it shows. */
function findReaction(
  { sale, seconds, isTotalKnown }: Scene,
  position: number,
): { action: Action; seconds?: number } {
  const isBuyer = position === sale.buyer;
  const since = seconds - totalSecondsOf(sale);
  if (!isTotalKnown) {
    if (isBuyer) {
      return seconds < outSecondsOf(0)
        ? { action: "CHEER" }
        : { action: "GUARD" };
    }
    return { action: "STAND" };
  }
  const profit = findProfit(sale);
  if (sale.buyer === undefined || profit === 0) return { action: "STAND" };
  if (profit > 0) return { action: isBuyer ? "CHEER" : "SULK" };
  // Nothing cheers up like the bad luck of others.
  if (!isBuyer) return { action: "CHEER" };
  return since < 0.4
    ? { action: "STAGGER", seconds: since }
    : { action: "SULK" };
}
