import { type Bone, Group, Vector3 } from "three";
import {
  type Board,
  cleaver,
  isSliced,
  readState,
} from "../../../shared/minigames/cleaver.ts";
import { findGrowth } from "../../../shared/minigames/field-size.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import { colorOf } from "../../characters.ts";
import { figureNames } from "../figures/cast.ts";
import { seatHeightOf } from "../figures/seat.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import { type Shot, stepBack } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { createCylinder, createDisc } from "../shapes/geometries.ts";
import { Cleavers } from "./cleavers.ts";
import { findFlagPlace, spineY } from "./measures.ts";
import { buildFlag, buildWorktop } from "./worktop.ts";

export const fieldOfView = 34;

/** From above the front, with both ends of the board in the picture. */
export function createGameShot(figureCount: number): Shot {
  const { width } = findGrowth(figureCount);
  const shot: Shot = { position: [0, 8, 12.6], target: [0, 1.9, 0] };
  return stepBack(shot, 1 + 0.85 * (width - 1));
}
/** The explanation covers the left side, so everything else is on the right. */
const introShot: Shot = {
  position: [-6.8, 4.4, 12.4],
  target: [-6.6, 2.2, 0],
};

const slicesPerFigure = 7;
/** So long, a leader enjoys a good blow. */
const gloatSeconds = 1.1;

/** Hackbeil: a kitchen for giants, and a board that remembers everything. */
export function buildCleaverScenery(board: Board): BuildScenery {
  return (workshop) => createScenery(workshop, board);
}

function createScenery(workshop: Workshop, board: Board): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { leaderCount, goal, plan } = board;
  const gameShot = createGameShot(cast.length);
  const kitchen = new Group();
  buildWorktop(kitchen, plan, leaderCount);
  const pieces = new Pieces();
  const cleavers = new Cleavers(pieces, leaderCount);
  const home = Array.from({ length: goal }, () => pieces.add(buildFlag));
  const carried = cast.map(() => pieces.add(buildFlag));
  const colors = cast.map((name) => colorOf(figureNames.indexOf(name)));
  // Everybody has slices of their own color.
  const slices = colors.map(
    (color) =>
      new Debris(pieces, {
        shapes: [(slice) => buildSlice(slice, color)],
        count: slicesPerFigure,
        life: 1.15,
        gravity: 13,
        spin: 0.6,
      }),
  );
  const chips = new Debris(pieces, {
    shapes: [
      chip(0.3, 0.08, palette.palePlank, 0.05),
      chip(0.18, 0.07, "#b97f3c", 0.05),
    ],
    count: 24,
    life: 0.7,
    gravity: 16,
  });
  const dust = new Debris(pieces, {
    shapes: [cloud(0.14, "#e8cfa0"), cloud(0.11, "#d9b87a")],
    count: 16,
    life: 0.42,
    gravity: -1,
    size: [0.5, 1.7],
    spin: 0.1,
  });
  pieces.bake(baker, materials);

  const hand = new Vector3();
  let beat = 0;
  let knownFlags = board.details.flags;
  let secondsSinceFlag = Infinity;
  const wasSliced = cast.map(() => false);
  const states = Array.from({ length: leaderCount }, () => "HANGING");
  const secondsSinceHit = Array.from({ length: leaderCount }, () => Infinity);

  function noticeBlows(pawns: readonly Pawn[]): void {
    for (let leader = 0; leader < leaderCount; leader++) {
      const pawn = pawns[leader];
      if (!pawn) continue;
      const state = readState(pawn);
      const isDown = state === "DOWN";
      const wasDown = states[leader] === "DOWN";
      states[leader] = state;
      if (!isDown || wasDown) continue;
      const { x, z } = pawn;
      chips.burst([x, 0.2, z + 0.8], 5, [0, 3.6, 0.6], 2.6);
      chips.burst([x, 0.2, z - 0.8], 4, [0, 3.6, 0], 2.6);
      dust.burst([x - 0.7, 0.15, z], 3, [-1.4, 0.4, 0], 1);
      dust.burst([x + 0.7, 0.15, z], 3, [1.4, 0.4, 0], 1);
      camera.shake(0.13);
    }
    pawns.forEach((pawn, position) => {
      const isGone = isSliced(pawn);
      if (isGone && !wasSliced[position]) {
        const place = [pawn.x, 0.9, pawn.z] as const;
        slices[position]?.burst(place, slicesPerFigure, [0, 5.4, 0.9], 3.4);
        const leader = findClosest(pawn, pawns.slice(0, leaderCount));
        secondsSinceHit[leader] = 0;
      }
      wasSliced[position] = isGone;
    });
  }

  function showHome(seconds: number, isCalm: boolean): void {
    const { flags } = board.details;
    secondsSinceFlag += seconds;
    if (flags > knownFlags) secondsSinceFlag = 0;
    knownFlags = flags;
    home.forEach((flag: Bone, index) => {
      if (index >= flags) return hidePiece(flag);
      const { x, z } = findFlagPlace(index, goal, plan);
      const isNew = index === flags - 1 && secondsSinceFlag < 0.8;
      const swing =
        isNew && !isCalm ? 0.6 * Math.exp(-4 * secondsSinceFlag) : 0;
      flag.position.set(x, 0, z);
      flag.rotation.set(0, 0.25, swing * Math.sin(beat * 24));
      flag.scale.setScalar(0.92);
    });
  }

  return {
    objects: [materials.createGroup(baker.bake(kitchen)), pieces.object],
    framing: {
      center: new Vector3(0, 0.6, -0.8),
      extent: plan.halfWidth + 5.8,
      lineScale: 1.05,
    },

    turnToCamera: 0.45,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      return { ...findVictoryShot(winners, pawns, leaderCount), pace: 2.2 };
    },

    advance({ pawns, step, phase }, seconds, isCalm) {
      beat += seconds;
      const isRunning = phase === "PLAYING" || phase === "COUNTDOWN";
      cleavers.show(board, pawns, step, isRunning);
      showHome(seconds, isCalm);
      noticeBlows(pawns);
      for (const shower of [...slices, chips, dust]) shower.advance(seconds);
      secondsSinceHit.forEach((since, leader) => {
        secondsSinceHit[leader] = since + seconds;
      });
    },

    direct(figure, position, { pawns, phase, winners }: Moment) {
      const pawn = pawns[position];
      const name = cast[position];
      if (!pawn || !name) return false;
      // Nothing is left of them but slices, and those fly on their own.
      figure.object.visible = !isSliced(pawn);
      if (position >= leaderCount) return isSliced(pawn);
      const state = readState(pawn);
      const seat = spineY + 0.18 - seatHeightOf(name, minigameScale[name]);
      const isDown = state === "DOWN";
      figure.position.set(pawn.x, (isDown ? -0.12 : pawn.y) + seat, pawn.z);
      figure.heading = 0.12 * Math.sign(pawn.velocityX);
      figure.speed = 0;
      const isOver = phase === "RANKING";
      const isHappy = (secondsSinceHit[position] ?? 0) < gloatSeconds;
      if (isOver) {
        figure.position.y = pawn.y + spineY + 0.18;
        figure.heading = 0;
        figure.perform(winners.includes(position) ? "CHEER" : "SULK");
      } else if (isHappy && state === "HANGING") figure.perform("CHEER");
      else figure.perform(state === "FALLING" ? "FALL" : "RIDE");
      return true;
    },

    // Whoever sits up there wants to see where the blade comes down.
    groundBelow: () => 0,

    dress(figure, position, { pawns }: Moment) {
      const [flag, pawn] = [carried[position], pawns[position]];
      if (!flag || !pawn) return;
      if (!pawn.loot || isSliced(pawn)) return hidePiece(flag);
      figure.placeOf("rightHand", hand);
      flag.position.set(hand.x, hand.y - 0.35, hand.z);
      const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
      // The paper always flies behind whoever carries it.
      const isLeftward = pawn.facingX < 0;
      flag.rotation.order = "YXZ";
      flag.rotation.set(
        0,
        isLeftward ? 0.2 : Math.PI - 0.2,
        -0.05 * speed + 0.08 * Math.sin(beat * 13),
      );
      flag.scale.setScalar(1.15);
    },
  };
}

function findClosest(pawn: Pawn, leaders: readonly Pawn[]): number {
  const distances = leaders.map(({ x }) => Math.abs(x - pawn.x));
  return distances.indexOf(Math.min(...distances));
}

/** As round as a vegetable, and as thick as the blade is blunt. */
function buildSlice(slice: Thing, color: string): void {
  addPart(slice, createCylinder(0.36, 0.36, 0.13, 20), cel(color));
  for (const side of [-1, 1]) {
    const flesh = createDisc(0.29, 20);
    const part = addDecal(slice, flesh, cel("#f3e7bd"), [0, side * 0.067, 0]);
    part.rotation.x = -side * (Math.PI / 2);
  }
}

/** The ranking covers the left side, so the winners stand on the right. */
function findVictoryShot(
  winners: readonly number[],
  pawns: readonly Pawn[],
  leaderCount: number,
): Shot {
  const standing = pawns.filter((_, position) => winners.includes(position));
  const count = Math.max(1, standing.length);
  const x = standing.reduce((sum, pawn) => sum + pawn.x, 0) / count;
  const z = standing.reduce((sum, pawn) => sum + pawn.z, 0) / count;
  const farthest = Math.max(1, ...standing.map((pawn) => Math.abs(pawn.x - x)));
  const isAbove = (winners[0] ?? 0) < leaderCount;
  const distance = 6.4 + farthest * 1.9;
  const y = isAbove ? cleaver.hangingY + 1.2 : 0;
  return {
    position: [x - distance * 0.06, y + 1.4 + distance * 0.26, z + distance],
    target: [x - distance * 0.17, y + 0.9, z],
  };
}
