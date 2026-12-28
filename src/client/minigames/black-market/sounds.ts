import { type Good, sumUp } from "../../../shared/minigames/black-market.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { cashCaught, cashPaid, shrug } from "../../sound/effects/board.ts";
import { crateLands } from "../../sound/effects/goods.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import { panOf } from "../../sound/speaker.ts";
import {
  dropSeconds,
  type MarketWatch,
  outSecondsOf,
  type Scene,
  totalSecondsOf,
} from "./market-watch.ts";

/**
 * Somebody counts toads in their pocket. It sounds the same for more and for
 * less, and does not tell how many of them it were.
 */
const countsToads: SoundDesign = {
  name: "Schwarzmarkt counting",
  seconds: 0.5,
  level: "DETAIL",
  build(studio) {
    for (let coin = 0; coin < 6; coin++) {
      studio.strike(materials.coin, {
        at: coin * 0.075 + studio.between(0, 0.02),
        pitch: studio.between(1500, 2300),
        force: studio.between(0.4, 0.7),
        ringing: 0.35,
      });
    }
  },
};

/** An envelope on the crate. What is in it, that is nobody's business. */
const handsIn: SoundDesign = {
  name: "Schwarzmarkt bid",
  seconds: 0.26,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 0.8],
        [0.07, 0],
      ],
      into: studio.filter("bandpass", 2400, 0.8),
    });
    studio.strike(materials.wood, { at: 0.05, pitch: 340, force: 0.9 });
  },
};

/** All bids are up, and the hammer falls. */
const bidsOpen: SoundDesign = {
  name: "Schwarzmarkt hammer",
  seconds: 0.55,
  level: "SIGNAL",
  build(studio) {
    for (const [at, force] of [
      [0, 0.8],
      [0.16, 1],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, 380],
          [0.04, 230],
          [0.2, 180],
        ],
        volume: [
          [0, force],
          [0.05, 0.6 * force],
          [0.2, 0],
        ],
        into: studio.dirt(5, studio.filter("lowpass", 2600)),
      });
      studio.strike(materials.wood, { at, pitch: 250, force: 0.6 * force });
    }
  },
};

/** The lid, and whatever was still holding it. */
const boardsBurst: SoundDesign = {
  name: "Schwarzmarkt boards burst",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.05, 0],
      ],
      into: studio.filter("bandpass", 1500, 0.6),
    });
    for (let board = 0; board < 6; board++) {
      studio.strike(materials.wood, {
        at: board * 0.045,
        pitch: studio.between(200, 420),
        force: 1 - board * 0.13,
      });
    }
  },
};

const treasureShines: SoundDesign = {
  name: "Schwarzmarkt treasure",
  seconds: 0.75,
  level: "EVENT",
  build(studio) {
    for (const [at, pitch] of [
      [0, 1046],
      [0.05, 1568],
      [0.1, 2093],
    ] as const) {
      studio.strike(materials.bell, { at, pitch, force: 0.7, ringing: 0.28 });
    }
  },
};

/** Something to eat, and probably still good. */
const foodPlops: SoundDesign = {
  name: "Schwarzmarkt food",
  seconds: 0.28,
  level: "EVENT",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 300],
        [0.09, 620],
      ],
      volume: [
        [0, 0.3],
        [0.03, 1],
        [0.17, 0],
      ],
    });
    studio.strike(materials.bone, { at: 0.08, pitch: 800, force: 0.6 });
  },
};

/** Nobody would even take this as a present. */
const rubbishDrops: SoundDesign = {
  name: "Schwarzmarkt rubbish",
  seconds: 0.45,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.body, { pitch: 150, force: 1 });
    studio.strike(materials.sheet, { at: 0.03, pitch: 270, force: 0.5 });
    studio.tone({
      at: 0.06,
      pitch: [
        [0, 260],
        [0.26, 130],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.1],
        [0.04, 0.6],
        [0.3, 0],
      ],
      into: studio.filter("lowpass", 1100),
    });
  },
};

const bombStinks: SoundDesign = {
  name: "Schwarzmarkt stink bomb",
  seconds: 1.25,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    studio.strike(materials.glass, { pitch: 1250, force: 1, ringing: 0.5 });
    // Nobody can smell it here, so everybody has to hear it.
    studio.tone({
      at: 0.05,
      pitch: [
        [0, 150],
        [0.3, 105],
        [0.8, 82],
        [1.1, 60],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.2],
        [0.04, 1],
        [0.7, 0.8],
        [1.1, 0],
      ],
      into: studio.dirt(
        4,
        studio.flutter(24, 0.9, studio.filter("lowpass", 1300, 1.5)),
      ),
    });
    studio.noise({
      at: 0.04,
      volume: [
        [0, 0.6],
        [1.1, 0],
      ],
      into: studio.filter("bandpass", 3300, 0.8),
    });
  },
};

const goodSounds: Readonly<Record<Good, SoundDesign>> = {
  GOLD: treasureShines,
  SILVER: treasureShines,
  TRUFFLE: foodPlops,
  SOUP: foodPlops,
  SHOE: rubbishDrops,
  FISH: rubbishDrops,
  RAT: rubbishDrops,
  STINK_BOMB: bombStinks,
};
const goodPitches: Readonly<Partial<Record<Good, number>>> = {
  SILVER: 0.84,
  SOUP: 0.85,
  SHOE: 1.15,
  RAT: 0.9,
};
/** Until something is out of the crate far enough, in seconds. */
const flyOutSeconds = 0.14;
/** Counting goes on for so long, however often the bid changes, in steps. */
const countingSteps = 24;
/** Whoever opens the page later than that has missed something, in seconds. */
const longestDelay = 0.4;
/** In meters, from the middle to the edge of the picture. */
const halfWidth = 5.5;

/** Something that happens while a sale is shown, in seconds since the bids. */
interface SaleSound {
  readonly at: number;
  readonly design: SoundDesign;
  readonly pan?: number;
  readonly pitch?: number;
}

/** The same for everybody, no matter what they saw through their crack. */
function listSaleSounds({ sale }: Scene, buyerPan: number): SaleSound[] {
  const { shown, hidden, buyer } = sale;
  const total = totalSecondsOf(sale);
  const sounds: SaleSound[] = [
    { at: 0, design: bidsOpen },
    { at: outSecondsOf(0), design: boardsBurst },
    ...hidden.map((good, index) => ({
      at: outSecondsOf(index) + flyOutSeconds,
      design: goodSounds[good],
      pitch: goodPitches[good] ?? 1,
    })),
  ];
  // Everybody saw it coming, but it still stinks.
  if (shown.includes("STINK_BOMB") && !hidden.includes("STINK_BOMB")) {
    sounds.push({ at: total, design: bombStinks });
  }
  if (buyer === undefined) return [...sounds, { at: total, design: shrug }];
  if ((sale.bids[buyer] ?? 0) > 0) {
    sounds.push({ at: outSecondsOf(0), design: cashPaid, pan: buyerPan });
  }
  const worth = sumUp(sale);
  if (worth === 0) return sounds;
  const design = worth > 0 ? cashCaught : cashPaid;
  return [...sounds, { at: total, design, pan: buyerPan }];
}

/**
 * A bid is secret until all of them are opened, and so is what somebody saw
 * through their own crack: nothing here depends on either of them before.
 */
export function createBlackMarketSounds(watch: MarketWatch): MinigameSounds {
  /** How many crates have landed, and who has handed in a bid for this one. */
  let landedCrates = 0;
  let hasBid: readonly boolean[] = [];
  let ownBid: number | undefined;
  let countsUntil = 0;
  /** What was heard of the latest sale, in seconds since the bids. */
  let heard = { step: -1, seconds: 0 };

  return {
    designs: [
      crateLands,
      countsToads,
      handsIn,
      bidsOpen,
      boardsBurst,
      treasureShines,
      foodPlops,
      rubbishDrops,
      bombStinks,
      cashPaid,
      cashCaught,
      shrug,
    ],

    play(speaker, { now, own }) {
      const { phase, pawns, step, seenStep } = now;
      if (phase !== "PLAYING") return;
      const panOfPawn = (position: number) =>
        panOf(pawns[position]?.x ?? 0, halfWidth);

      const scene = watch.findScene(now);
      if (scene) {
        const { sale, seconds } = scene;
        if (sale.step !== heard.step) {
          heard = { step: sale.step, seconds: seconds - longestDelay };
        }
        const from = heard.seconds;
        for (const one of listSaleSounds(scene, panOfPawn(sale.buyer ?? -1))) {
          const { at, design, pan = 0, pitch = 1 } = one;
          if (at <= from || at > seconds) continue;
          speaker.play(design, { pan, pitch });
        }
        heard = { step: sale.step, seconds };
        hasBid = [];
        ownBid = undefined;
        return;
      }

      const { details } = watch;
      const landed = (seenStep - details.comesAt) / stepsPerSecond;
      const isPending = watch.findPendingSale(now) !== undefined;
      const isThere = details.shown !== undefined && landed >= dropSeconds;
      if (isThere && !isPending && landedCrates <= details.log.length) {
        landedCrates = details.log.length + 1;
        if (landed < dropSeconds + longestDelay) speaker.play(crateLands);
      }

      // Once the time is up, all bids count, but nobody has handed in anything.
      if (isPending || landed < 0) return;
      const bidding = watch.readOwnBid(now);
      const hasChanged = ownBid !== undefined && ownBid !== bidding?.bid;
      ownBid = bidding?.bid;
      if (hasChanged && step >= countsUntil) {
        countsUntil = step + countingSteps;
        speaker.play(countsToads);
      }
      const known = hasBid;
      hasBid = pawns.map((_, position) =>
        position === own && bidding
          ? bidding.isDone
          : watch.isDone(position, now),
      );
      for (const [position, isDone] of hasBid.entries()) {
        if (!isDone || known[position] !== false) continue;
        speaker.play(handsIn, {
          pan: panOfPawn(position),
          volume: position === own ? 1 : 0.6,
        });
      }
    },
  };
}
