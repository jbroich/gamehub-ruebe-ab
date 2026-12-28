import {
  type Crew,
  crosscut as rules,
  readJump,
  readSaw,
  type Saw,
  teamOf,
} from "../../../shared/minigames/crosscut.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";

/** The first teeth of a stroke. Without it, nobody would feel the rhythm. */
const teethBite: SoundDesign = {
  name: "Baumsäge teeth bite",
  seconds: 0.12,
  level: "ACTION",
  build(studio) {
    studio.noise({
      volume: [
        [0, 1],
        [0.03, 0.6],
        [0.1, 0],
      ],
      into: studio.flutter(64, 0.7, studio.filter("bandpass", 1900, 0.9)),
    });
    studio.strike(materials.sheet, { pitch: 560, force: 0.4, ringing: 0.15 });
    studio.strike(materials.wood, { pitch: 230, force: 0.6, ringing: 0.6 });
  },
};

/** Tooth after tooth goes through something wet. Runs as fast as the blade. */
const sawRuns: SoundDesign = {
  name: "Baumsäge stroke",
  seconds: 1,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    const steady = (volume: number) =>
      [
        [0, volume],
        [studio.seconds, volume],
      ] as const;
    studio.noise({
      volume: steady(1),
      into: studio.flutter(
        38,
        0.95,
        studio.filter("bandpass", 1500, 1.1),
        "triangle",
      ),
    });
    studio.noise({
      volume: steady(0.35),
      into: studio.flutter(38, 0.6, studio.filter("bandpass", 4200, 1.2)),
    });
    studio.tone({
      pitch: 114,
      shape: "sawtooth",
      volume: steady(0.2),
      into: studio.filter("bandpass", 520, 1),
    });
  },
};

/** Handed over so well that the blade sings. */
const bladeSings: SoundDesign = {
  name: "Baumsäge clean handover",
  seconds: 0.36,
  level: "ACTION",
  build(studio) {
    for (const [ratio, volume] of [
      [1, 1],
      [2.01, 0.3],
    ] as const) {
      studio.tone({
        pitch: [
          [0, 620 * ratio],
          [0.09, 830 * ratio],
          [0.34, 800 * ratio],
        ],
        volume: [
          [0, 0.3 * volume],
          [0.03, volume],
          [0.34, 0],
        ],
        vibrato: { perSecond: 9, depth: 0.012 },
      });
    }
  },
};

/** Both pull, and the blade does not know where to go. */
const bladeBends: SoundDesign = {
  name: "Baumsäge blade bends",
  seconds: 1,
  level: "ACTION",
  isLoop: true,
  build(studio) {
    for (const [pitch, volume] of [
      [185, 1],
      [283, 0.7],
      [431, 0.5],
    ] as const) {
      studio.tone({
        pitch,
        shape: "sawtooth",
        volume: [
          [0, volume],
          [studio.seconds, volume],
        ],
        into: studio.flutter(12, 0.9, studio.filter("bandpass", 950, 0.9)),
      });
    }
  },
};

/** Now it knows: nowhere. */
const bladeJams: SoundDesign = {
  name: "Baumsäge blade jams",
  seconds: 0.95,
  level: "EVENT",
  isImportant: true,
  build(studio) {
    studio.strike(materials.sheet, { pitch: 215, force: 1, ringing: 0.6 });
    studio.strike(materials.wood, { pitch: 170, force: 1 });
    // Steel that would like to be straight again
    studio.tone({
      at: 0.02,
      pitch: [
        [0, 330],
        [0.12, 255],
        [0.85, 235],
      ],
      shape: "triangle",
      volume: [
        [0, 0.2],
        [0.04, 1],
        [0.88, 0],
      ],
      into: studio.flutter(
        [
          [0, 13],
          [0.85, 27],
        ],
        0.95,
      ),
    });
  },
};

const bladeComesFree: SoundDesign = {
  name: "Baumsäge blade is free",
  seconds: 0.35,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 410, force: 0.9, ringing: 0.4 });
    studio.tone({
      pitch: [
        [0, 240],
        [0.1, 640],
        [0.3, 560],
      ],
      shape: "triangle",
      volume: [
        [0, 0.4],
        [0.05, 0.9],
        [0.3, 0],
      ],
      into: studio.flutter(33, 0.7),
    });
  },
};

/** Two boots on a wedge, and the cut opens a bit. */
const wedgeSinks: SoundDesign = {
  name: "Baumsäge wedge",
  seconds: 0.45,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.wood, { pitch: 150, force: 1 });
    studio.strike(materials.wood, { at: 0.015, pitch: 330, force: 0.7 });
    studio.noise({
      at: 0.03,
      volume: [
        [0, 0.9],
        [0.28, 0],
      ],
      into: studio.flutter(29, 0.8, studio.filter("bandpass", 1100, 0.9)),
    });
  },
};

/** The same boots on the blade, because nobody waited until it turned. */
const bladeIsHit: SoundDesign = {
  name: "Baumsäge boots on the blade",
  seconds: 0.5,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 390, force: 1, ringing: 0.7 });
    studio.strike(materials.iron, { at: 0.02, pitch: 640, force: 0.6 });
  },
};

/** Both halves lean apart a bit more, and are not happy about it. */
const pumpkinCreaks: SoundDesign = {
  name: "Baumsäge pumpkin creaks",
  seconds: 0.6,
  level: "ACTION",
  build(studio) {
    studio.tone({
      pitch: [
        [0, 175],
        [0.3, 260],
        [0.55, 215],
      ],
      shape: "sawtooth",
      volume: [
        [0, 0.4],
        [0.2, 1],
        [0.56, 0],
      ],
      into: studio.flutter(
        [
          [0, 34],
          [0.55, 14],
        ],
        1,
        studio.filter("bandpass", 850, 1.2),
        "triangle",
      ),
    });
  },
};

/** It cracks, then both halves hit the ground, and then come the insides. */
const pumpkinFalls: SoundDesign = {
  name: "Baumsäge pumpkin falls apart",
  seconds: 1.5,
  level: "SIGNAL",
  isImportant: true,
  build(studio) {
    for (const [at, pitch] of [
      [0, 210],
      [0.03, 340],
      [0.08, 260],
    ] as const) {
      studio.strike(materials.wood, { at, pitch, force: 1 });
    }
    studio.noise({
      volume: [
        [0, 0.8],
        [0.42, 0],
      ],
      into: studio.flutter(24, 0.9, studio.filter("bandpass", 1300, 0.8)),
    });
    for (const [at, pitch] of [
      [0.55, 230],
      [0.6, 190],
    ] as const) {
      studio.tone({
        at,
        pitch: [
          [0, pitch],
          [0.12, pitch / 2.6],
        ],
        volume: [
          [0, 1],
          [0.4, 0],
        ],
        into: studio.dirt(7, studio.filter("lowpass", 1500)),
      });
    }
    for (let blob = 0; blob < 7; blob++) {
      studio.noise({
        at: 0.62 + blob * 0.095 + studio.between(0, 0.03),
        volume: [
          [0, 0.7 - blob * 0.08],
          [0.07, 0],
        ],
        into: studio.filter("bandpass", studio.between(700, 1500), 1.4),
      });
    }
  },
};

/** One pumpkin stands on the left, the other one on the right. */
const pans = [-0.45, 0.45] as const;
/** How deep a cut is when the pumpkin creaks. In the end, more often. */
const creakDepths = [0.2, 0.4, 0.6, 0.75, 0.87, 0.95] as const;
/** A blow bends the blade by more than two who pull ever do in one step. */
const blow = (rules.wedge.dent + rules.bend.jerk) / 2;
/** Bent more than this, the handles turn red. Everything else is just sloppy. */
const leastBend = 0.25;
/**
 * No stroke is shorter than this, in steps. A page guesses what the others do,
 * and when it takes that back, nothing may be heard twice.
 */
const shortestStroke = 5;

/**
 * Everything that sounds here can be seen at the saw. Nobody gives a beat in
 * this game, so there is no music either: the saw is all there is.
 */
export function createCrosscutSounds(crews: readonly Crew[]): MinigameSounds {
  const heard = crews.map(() => ({
    bittenAt: -Infinity,
    sungAt: -Infinity,
    creaks: 0,
  }));

  return {
    designs: [
      teethBite,
      sawRuns,
      bladeSings,
      bladeBends,
      bladeJams,
      bladeComesFree,
      wedgeSinks,
      bladeIsHit,
      pumpkinCreaks,
      pumpkinFalls,
    ],
    music: "SILENCE",
    hasSteps: false,

    play(speaker, { now, before, own }) {
      const { phase, step, pawns } = now;
      if (phase === "EXPLAINING") return;
      const ownTeam = own < 0 ? undefined : teamOf(own, pawns.length);
      for (const [team, crew] of crews.entries()) {
        const [saw, last] = [readSaw(pawns, crew), readSaw(before.pawns, crew)];
        const known = heard[team];
        if (!known) continue;
        const isOwn = ownTeam === undefined || team === ownTeam;
        const pan = pans[team] ?? 0;
        const place = { pan, volume: isOwn ? 1 : 0.4 };

        const haste = Math.abs(saw.speed) / rules.fastest;
        const isPlaying = phase === "PLAYING" && saw.depth < 1;
        // Ritsch to one side, ratsch to the other one. A closed cut is duller.
        const tone = (saw.speed < 0 ? 1 : 0.82) * (1 - 0.2 * saw.pinch);
        speaker.keep(sawRuns, {
          pan,
          volume: isPlaying ? place.volume * Math.min(1, 1.4 * haste) : 0,
          pitch: tone * (0.75 + 0.55 * haste),
          voice: team,
        });
        const isNewStroke =
          saw.speed !== 0 && Math.sign(saw.speed) !== Math.sign(last.speed);
        if (isNewStroke && step - known.bittenAt >= shortestStroke) {
          known.bittenAt = step;
          const pitch = tone * (0.95 + 0.4 * saw.swing);
          speaker.play(teethBite, { ...place, pitch });
        }
        if (
          isCleanHandover(saw, last) &&
          step - known.sungAt >= shortestStroke
        ) {
          known.sungAt = step;
          const pitch = 0.85 + 0.65 * saw.swing;
          speaker.play(bladeSings, { ...place, pitch });
        }

        const isJammed = saw.jamSteps > 0;
        if (!isJammed && saw.bend > leastBend) {
          speaker.keep(bladeBends, {
            pan,
            // One step too long is no drama yet.
            volume: place.volume * (saw.bend - leastBend + 0.25),
            pitch: 0.8 + 0.8 * saw.bend,
            voice: team,
          });
        }
        const loud = { pan, volume: isOwn ? 1 : 0.6 };
        if (isJammed && last.jamSteps === 0) speaker.play(bladeJams, loud);
        if (!isJammed && last.jamSteps > 0) speaker.play(bladeComesFree, place);

        if (hasLanded(crew, pawns, before.pawns)) {
          const isBad =
            saw.bend - last.bend > blow || saw.jamSteps > last.jamSteps;
          speaker.play(isBad ? bladeIsHit : wedgeSinks, place);
        }

        const creaks = creakDepths.filter((depth) => saw.depth >= depth).length;
        if (creaks > known.creaks && saw.depth < 1) {
          speaker.play(pumpkinCreaks, {
            pan,
            volume: place.volume * (0.6 + 0.4 * saw.depth),
            pitch: 1.15 - 0.4 * saw.depth,
          });
        }
        known.creaks = Math.max(known.creaks, creaks);
        if (saw.depth >= 1 && last.depth < 1) speaker.play(pumpkinFalls, loud);
      }
    },
  };
}

/** Only whoever takes over in time makes the team faster. */
function isCleanHandover(saw: Saw, last: Saw): boolean {
  return saw.puller !== last.puller && saw.swing > last.swing;
}

/** Whether somebody has come down on top of the pumpkin. */
function hasLanded(
  { top = -1 }: Crew,
  pawns: readonly Pawn[],
  before: readonly Pawn[],
): boolean {
  const [pawn, last] = [pawns[top], before[top]];
  if (!pawn || !last) return false;
  return readJump(last) > 0 && readJump(pawn) === 0;
}
