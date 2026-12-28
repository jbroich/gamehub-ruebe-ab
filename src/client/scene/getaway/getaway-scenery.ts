import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  type Ballast,
  findJob,
  getaway,
  isInSlipstream,
  type Road,
  vanPlaces,
  wayOf,
} from "../../../shared/minigames/getaway.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { placeOn, speedsOf } from "../../../shared/vehicle.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { seatHeightOf } from "../figures/seat.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import {
  createBlock,
  createBox,
  createCylinder,
} from "../shapes/geometries.ts";
import { Obstacles } from "./roadblocks.ts";
import { Slipstream } from "./slipstream.ts";
import {
  blockCount,
  blockLength,
  buildBridge,
  buildEvening,
  buildLeaf,
  buildStreetBlock,
  firstBlockZ,
} from "./street.ts";
import { Van, vanHeights, vanPaints } from "./van.ts";

export const fieldOfView = 42;

/**
 * From behind both vans, so that everybody sees who is behind whom and what the
 * others throw. Whoever is behind is always large.
 * @param x Where the own van is on the road.
 * @param z Where the one behind is, and `lead` how far the other one is ahead.
 */
export function createGameShot(x: number, z: number, lead: number): Shot {
  const height = 5.5 + Math.min(12, lead) * 0.1;
  return {
    position: [x * 0.45, height, z + 10.2],
    target: [x * 0.4, 0.35, z - 5.5 - Math.min(12, lead) * 0.3],
  };
}
/** The explanation covers the left side, so both vans are on the right. */
const introShot: Shot = {
  position: [-3.3, 2.7, 9],
  target: [-1.75, 1.45, 0],
};
/** So many copies of the street are around the camera. */
const copies = 4;
/** On top of the towers, the leaf of the bridge begins behind them. */
const hinge = -30;
const sweepSteps = 9;

/** Fluchtwagen: a street, two vans and everything that falls off them. */
export function buildGetawayScenery(road: Road): BuildScenery {
  return (workshop) => createScenery(workshop, road);
}

interface Vehicle {
  readonly model: Van;
  readonly broom: Bone;
  readonly slipstream: Slipstream;
  heading: number;
  turn: number;
  /** How much of its slipstream is to be seen, from 0 to 1. */
  wind: number;
  wasDazed: boolean;
}

function createScenery(workshop: Workshop, road: Road): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { crews } = road.details;
  const plan = new Group();
  buildStreetBlock(plan);
  const cellOf = ({ x, z }: Vector3) =>
    `${Math.sign(Math.round(x / 6))} ${Math.round(z / 20)}`;
  const batches = baker.bake(plan, { cellOf });
  const streets = Array.from({ length: copies }, () =>
    materials.createGroup(batches),
  );
  const evening = new Group();
  buildEvening(evening);
  const horizon = materials.createGroup(baker.bake(evening));
  const crossing = new Group();
  buildBridge(crossing);
  const bridge = materials.createGroup(baker.bake(crossing));
  bridge.position.z = -getaway.length;

  const pieces = new Pieces();
  const vans: Vehicle[] = vanPaints.map((paint) => ({
    model: new Van(pieces, paint),
    broom: pieces.add(buildBroom),
    slipstream: new Slipstream(pieces),
    heading: Math.PI,
    turn: 0,
    wind: 0,
    wasDazed: false,
  }));
  const leaf = pieces.add(buildLeaf);
  leaf.position.set(0, 0.02, -getaway.length + hinge);
  const obstacles = new Obstacles(pieces, road.blocks);
  const splinters = new Debris(pieces, {
    shapes: [
      chip(0.12, 0.5, palette.plank),
      chip(0.18, 0.32, palette.palePlank),
      chip(0.24, 0.3, palette.blue, 0.03),
      chip(0.1, 0.6, palette.bone),
    ],
    count: 46,
    life: 1.1,
    gravity: 15,
  });
  const smoke = new Debris(pieces, {
    shapes: [cloud(0.17, "#a7b3b5"), cloud(0.13, "#c9d2cd")],
    count: 34,
    life: 0.5,
    gravity: -1.8,
    size: [0.5, 1.8],
    spin: 0.08,
  });
  pieces.bake(baker, materials);

  const framing = { center: new Vector3(), extent: 19, lineScale: 1 };
  let beat = 0;
  /** How far the bridge has gone up. */
  let lift = 0;
  let before: readonly Ballast[] = [];

  function showVan(
    vehicle: Vehicle,
    pawn: Pawn,
    team: number,
    seconds: number,
  ): void {
    const { model } = vehicle;
    const heading = headingOf(pawn);
    const missing = Math.atan2(
      Math.sin(heading - vehicle.heading),
      Math.cos(heading - vehicle.heading),
    );
    const turned = missing * (1 - Math.exp(-22 * seconds));
    vehicle.heading += turned;
    if (seconds > 0) {
      const goal = turned / seconds;
      vehicle.turn += (goal - vehicle.turn) * (1 - Math.exp(-12 * seconds));
    }
    const { body } = model;
    body.position.set(pawn.x, 0, pawn.z);
    body.rotation.y = vehicle.heading;
    const { ahead } = speedsOf(pawn);
    model.show({
      way: wayOf(pawn),
      turn: vehicle.turn,
      daze: MathUtils.clamp(pawn.staggerSteps / 9, 0, 1),
      stock: road.readVan([...latest], team).stock,
      beat: beat + team * 0.7,
    });
    // Wind that nobody could use would only be in the way.
    const other = latest[crews[1 - team]?.[0] ?? -1] ?? pawn;
    const gap = wayOf(pawn) - wayOf(other);
    const isUseful = gap > 1.5 && gap < getaway.slipstream.to + 4;
    const goal = !isUseful ? 0 : isInSlipstream(other, pawn) ? 1 : 0.7;
    vehicle.wind += (goal - vehicle.wind) * (1 - Math.exp(-6 * seconds));
    vehicle.slipstream.show(pawn.x, pawn.z, vehicle.wind, beat);
    const isDazed = pawn.staggerSteps > 0;
    if (seconds > 0) {
      const back = placeOn(pawn, -1.9);
      if (isDazed && !vehicle.wasDazed) camera.shake(0.12);
      const pace = isDazed ? 22 : ahead > 5 ? 5 : 1.5;
      const isDue =
        Math.floor(beat * pace) !== Math.floor((beat - seconds) * pace);
      if (isDue) {
        const speed = pawn.velocityZ * 0.55;
        smoke.burst([back.x, 0.3, back.z], 1, [0, 0.7, speed], 0.5);
      }
    }
    vehicle.wasDazed = isDazed;
  }

  function showBroom(
    vehicle: Vehicle,
    pawns: readonly Pawn[],
    team: number,
  ): void {
    const { broom } = vehicle;
    const [driver = -1, , sweeper] = crews[team] ?? [];
    const van = pawns[driver];
    if (sweeper === undefined || !van) {
      broom.scale.setScalar(0);
      return;
    }
    const state = road.readVan(pawns, team);
    const age = getaway.broom.coolDown - state.sweepCoolDown;
    const swing =
      state.sweepCoolDown > 0
        ? Math.sin(MathUtils.clamp(age / sweepSteps, 0, 1) * Math.PI)
        : 0;
    const facing = {
      facingX: Math.sin(vehicle.heading),
      facingZ: Math.cos(vehicle.heading),
    };
    // The side of the van that is on the right on the screen.
    const { x, z } = placeOn({ ...van, ...facing }, vanPlaces.SWEEPER + 0.15);
    broom.scale.setScalar(1);
    broom.position.set(x + state.broom * 0.3, vanHeights.SWEEPER + 0.75, z);
    broom.rotation.set(
      0,
      vehicle.heading - state.broom * 0.5 + (swing - 0.5) * 1.5 * swing,
      0,
    );
  }

  /** What is gone was hit or swept away, and leaves something behind. */
  function showBallast(
    pawns: readonly Pawn[],
    step: number,
    seconds: number,
  ): void {
    const items = road.readBallast(pawns, step);
    const known = new Set(items.map(({ id }) => id));
    const last = Math.max(
      ...crews.map(([driver = 0]) => pawns[driver]?.z ?? 0),
    );
    for (const { id, x, z } of seconds > 0 ? before : []) {
      if (known.has(id) || z > last + 4) continue;
      splinters.burst([x, 0.5, z], 9, [0, 5, -7], 3);
    }
    before = items;
    obstacles.showBallast(items);
  }

  let latest: readonly Pawn[] = [];

  return {
    objects: [...streets, horizon, bridge, pieces.object],
    framing,
    markerSize: 0,

    shotFor({ phase, pawns, winners }, own) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const both = crews.map(([driver = 0]) => pawns[driver]);
      const [first, second] = both;
      const [zOne, zTwo] = [first?.z ?? 0, second?.z ?? 0];
      const [winner] = winners;
      if (phase === "RANKING" && winner !== undefined) {
        const van = both[findJob(road.details, winner).team];
        const [x, z] = [van?.x ?? 0, van?.z ?? 0];
        // From the front, because now everybody turns around.
        return {
          position: [x + 1.2, 3.1, z + 7.6],
          target: [x - 1.7, 1.6, z],
          pace: 2.6,
        };
      }
      const ownTeam = own < 0 ? undefined : findJob(road.details, own).team;
      const x =
        ownTeam === undefined
          ? ((first?.x ?? 0) + (second?.x ?? 0)) / 2
          : (both[ownTeam]?.x ?? 0);
      const shot = createGameShot(
        x,
        Math.max(zOne, zTwo),
        Math.abs(zOne - zTwo),
      );
      return { ...shot, pace: phase === "PLAYING" ? 11 : 3 };
    },

    advance({ pawns, phase, step }, seconds) {
      beat += seconds;
      latest = pawns;
      vans.forEach((vehicle, team) => {
        const pawn = pawns[crews[team]?.[0] ?? -1];
        if (pawn) showVan(vehicle, pawn, team, seconds);
        showBroom(vehicle, pawns, team);
      });
      const cameraZ = camera.target.z + 12;
      const from = Math.floor((firstBlockZ - cameraZ) / blockLength);
      streets.forEach((street, index) => {
        // Every copy goes to the next place that is free in front.
        const number = from + ((((index - from) % copies) + copies) % copies);
        street.position.z = firstBlockZ - number * blockLength;
        // Beyond the bridge, there is no street anymore.
        street.visible = number < blockCount;
      });
      horizon.position.set(camera.target.x * 0.8, 0, cameraZ - 112);
      framing.center.set(0, 0.5, camera.target.z + 1);
      const hits = obstacles.showBlocks(
        road.readBlocks(pawns),
        cameraZ,
        seconds,
      );
      for (const { x, z } of hits) {
        splinters.burst([x, 0.7, z], 12, [0, 5.5, -8], 3.5);
      }
      showBallast(pawns, step, seconds);
      if (phase === "RANKING") lift = Math.min(1, lift + seconds * 0.3);
      leaf.rotation.x = lift * 0.75;
      splinters.advance(seconds);
      smoke.advance(seconds);
    },

    direct(figure, position, { pawns, phase, winners }) {
      const { team, job } = findJob(road.details, position);
      const vehicle = vans[team];
      const van = pawns[crews[team]?.[0] ?? -1];
      const pawn = pawns[position];
      const name = cast[position];
      if (!vehicle || !van || !pawn || !name) return false;
      const { heading, model } = vehicle;
      const facing = {
        facingX: Math.sin(heading),
        facingZ: Math.cos(heading),
      };
      const { x, z } = placeOn({ ...van, ...facing }, vanPlaces[job]);
      const isDriver = job === "DRIVER";
      const lift = isDriver ? seatHeightOf(name, minigameScale[name]) : 0;
      const hop = model.body.position.y;
      figure.position.set(x, vanHeights[job] - lift + hop, z);
      figure.speed = Math.min(4, Math.abs(vehicle.turn) * 2.4);
      const side = vehicle.turn > 0 ? 1 : -1;
      // Whoever throws looks back, and that is right into the camera.
      const isLookingBack = job === "THROWER";
      figure.heading = isLookingBack ? heading + Math.PI : heading;
      figure.course = (isLookingBack ? 1 : -1) * side * (Math.PI / 2);
      if (phase === "RANKING") {
        figure.position.y = vanHeights[isDriver ? "THROWER" : job] + hop + 0.15;
        figure.heading = 0;
        figure.speed = 0;
        figure.perform(winners.includes(position) ? "CHEER" : "SULK");
        return true;
      }
      if (isDriver) figure.perform("DRIVE");
      else if (van.staggerSteps > 3) figure.perform("STAGGER");
      else if (isLookingBack && pawn.shoveCoolDownSteps > 10) {
        figure.perform("SHOVE", (24 - pawn.shoveCoolDownSteps) / 30);
      } else figure.perform("SURF");
      return true;
    },
  };
}

/** Bristles to the front, where nobody else would like to stand. */
function buildBroom(broom: Thing): void {
  const pole = createCylinder(0.035, 0.035, 2.3, 8);
  const stick = addPart(broom, pole, cel(palette.palePlank), [0, -0.42, 0.95]);
  stick.rotation.x = Math.PI / 2 + 0.42;
  const head = createBox(1.15, 0.16, 0.2, 0.04);
  addPart(broom, head, cel(palette.darkPlank), [0, -0.9, 2.02]);
  for (let bristle = 0; bristle < 9; bristle++) {
    const part = createBlock(0.1, 0.34, 0.16);
    const color = bristle % 2 ? palette.rust : palette.darkRust;
    addPart(broom, part, cel(color), [(bristle - 4) * 0.125, -1.1, 2.04]);
  }
}
