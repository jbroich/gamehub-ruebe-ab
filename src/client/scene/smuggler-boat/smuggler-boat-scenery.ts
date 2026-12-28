import { Group, MathUtils, Vector3 } from "three";
import {
  bowLength,
  benchPlaces,
  type Canal,
  findBench,
} from "../../../shared/minigames/smuggler-boat.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { placeOn, speedsOf } from "../../../shared/vehicle.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { seatHeightOf } from "../figures/seat.ts";
import { cloud, Debris, puff } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { Hazards } from "./barge.ts";
import { Boat, boatHeights, boatPaints } from "./boat.ts";
import { Lock, Trail } from "./lock.ts";
import { buildQuays } from "./quays.ts";

export const fieldOfView = 34;

/** The own boat is on the left, because everything comes from the right. */
const lookAhead = 3.2;
export function createGameShot(x: number): Shot {
  return {
    // So far to the front that the cards of the players end below the water.
    position: [x + lookAhead, 7.2, 13.9],
    target: [x + lookAhead, 0.45, 0.75],
  };
}
/**
 * From behind, because that is where everybody looks who rows. The explanation
 * covers the left side.
 */
const introShot: Shot = {
  position: [-5.6, 2.9, 8.6],
  target: [-1.55, 0.95, -0.9],
};
const turnToCamera = 0.62;

/** Schmugglerboot: the canal at night, and two boats that are not there. */
export function buildSmugglerBoatScenery(canal: Canal): BuildScenery {
  return (workshop) => createScenery(workshop, canal);
}

interface Craft {
  readonly model: Boat;
  readonly trail: Trail;
  heading: number;
  wasDazed: boolean;
  wasPulling: [boolean, boolean];
}

function createScenery(workshop: Workshop, canal: Canal): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { crews } = canal.details;
  const place = new Group();
  buildQuays(place);
  const cellOf = ({ x }: Vector3) => String(Math.round(x / 14));
  const surroundings = materials.createGroup(baker.bake(place, { cellOf }));

  const pieces = new Pieces();
  const crafts: Craft[] = boatPaints.map((paint, team) => ({
    model: new Boat(pieces, paint, crews[team]?.length === 3),
    trail: new Trail(pieces),
    heading: Math.PI / 2,
    wasDazed: false,
    wasPulling: [false, false],
  }));
  const lock = new Lock(pieces);
  const hazards = new Hazards(pieces);
  const drops = new Debris(pieces, {
    shapes: [puff(0.075, "#bfe0e0"), puff(0.05, "#8fc0c8")],
    count: 44,
    life: 0.75,
    gravity: 13,
    size: [1, 0.6],
  });
  const foam = new Debris(pieces, {
    shapes: [cloud(0.13, "#a9d0d0"), cloud(0.1, "#d6ebe4")],
    count: 26,
    life: 0.6,
    gravity: 0,
    size: [0.6, 1.5],
    lowest: -1,
    spin: 0.05,
  });
  pieces.bake(baker, materials);

  const framing = { center: new Vector3(), extent: 14, lineScale: 1.05 };
  const blade = new Vector3();
  let beat = 0;

  function showCraft(
    craft: Craft,
    pawns: readonly Pawn[],
    team: number,
    seconds: number,
  ): void {
    const [lead = 0, , stern] = crews[team] ?? [];
    const pawn = pawns[lead];
    if (!pawn) return;
    const { model } = craft;
    const state = canal.readBoat(pawns, team);
    const { ahead } = speedsOf(pawn);
    const heading = headingOf(pawn);
    const missing = Math.atan2(
      Math.sin(heading - craft.heading),
      Math.cos(heading - craft.heading),
    );
    craft.heading += missing * (1 - Math.exp(-24 * seconds));
    model.body.position.set(pawn.x, 0, pawn.z);
    model.body.rotation.y = craft.heading;
    const daze = MathUtils.clamp(state.daze / 10, 0, 1);
    const [helm = 0] = pawns[stern ?? -1]?.ride?.gauges ?? [];
    model.show(
      {
        oars: state.oars,
        pulls: state.pulls,
        helm,
        speed: Math.max(0, ahead),
        daze,
        beat: beat + team * 1.7,
      },
      seconds,
    );
    const strength = MathUtils.clamp((ahead - 0.6) / 2.4, 0, 1);
    craft.trail.show(pawn.x, pawn.z, strength, beat + team * 0.4);
    if (seconds === 0) return;
    model.body.updateMatrixWorld(true);
    ([0, 1] as const).forEach((side) => {
      const isPulling = state.pulls[side];
      const isDeep = isPulling && Math.abs(state.oars[side]) < 0.7;
      model.findBlade(side, blade);
      if (isPulling && !craft.wasPulling[side]) {
        drops.burst([blade.x, 0.1, blade.z], 4, [0, 2.4, 0], 1);
      }
      const isDue = Math.floor(beat * 9) !== Math.floor((beat - seconds) * 9);
      if (isDeep && isDue) {
        foam.burst([blade.x, 0.02, blade.z], 1, [-0.8, 0, 0], 0.3);
      }
      craft.wasPulling[side] = isPulling;
    });
    const isDazed = state.daze > 0;
    if (isDazed && !craft.wasDazed) {
      drops.burst([pawn.x + bowLength, 0.3, pawn.z], 16, [0, 4.4, 0], 2.6);
      camera.shake(0.07);
    }
    craft.wasDazed = isDazed;
  }

  return {
    objects: [surroundings, pieces.object],
    framing,
    // A ring on the water would only be in the way of the oars.
    markerSize: 0,

    shotFor({ phase, pawns, winners }, own) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const boatOf = (position: number) => {
        const { team } = findBench(canal.details, position);
        return pawns[crews[team]?.[0] ?? -1];
      };
      const [winner] = winners;
      if (phase === "RANKING" && winner !== undefined) {
        const { x = 0, z = 0 } = boatOf(winner) ?? {};
        return {
          position: [x + 2.4, 2.9, z + 7.2],
          target: [x - 1.5, 1, z - 0.4],
          pace: 2.6,
        };
      }
      const places = crews.map(([lead = 0]) => pawns[lead]?.x ?? 0);
      const [first, last] = [Math.max(...places), Math.min(...places)];
      const x = own < 0 ? first : (boatOf(own)?.x ?? 0);
      // The camera gives way a bit, so that both boats are in the picture.
      const shift = MathUtils.clamp((first + last - 2 * x) * 0.42, -1.9, 1.9);
      const shot = createGameShot(x + shift);
      return { ...shot, pace: phase === "PLAYING" ? 6 : 3 };
    },

    advance({ pawns, step }, seconds) {
      beat += seconds;
      crafts.forEach((craft, team) => showCraft(craft, pawns, team, seconds));
      lock.show(canal.readLock(pawns), beat);
      const { x } = camera.target;
      framing.center.set(x, 0.5, 0);
      const boats = crews.map(([lead = 0]) => pawns[lead]);
      hazards.show(canal.hazardsAt(step), x, beat, seconds, (buoy) =>
        boats.some(
          (boat) =>
            boat !== undefined &&
            Math.abs(buoy.x - boat.x) < bowLength + 0.2 &&
            Math.abs(buoy.z - boat.z) < 1,
        ),
      );
      drops.advance(seconds);
      foam.advance(seconds);
    },

    direct(figure, position, { pawns, phase, winners }) {
      const { team, bench } = findBench(canal.details, position);
      const craft = crafts[team];
      const boat = pawns[crews[team]?.[0] ?? -1];
      const name = cast[position];
      if (!craft || !boat || !name) return false;
      const { heading, model } = craft;
      const facing = {
        facingX: Math.sin(heading),
        facingZ: Math.cos(heading),
      };
      const { x, z } = placeOn({ ...boat, ...facing }, benchPlaces[bench]);
      const isStanding = bench === "STERN";
      const isOver = phase === "RANKING";
      const lift = isStanding ? 0 : seatHeightOf(name, minigameScale[name]);
      const height = isStanding ? boatHeights.floor : boatHeights.bench;
      const swell = model.body.position.y;
      figure.position.set(x, height - lift + swell + 0.16, z);
      figure.speed = 0;
      // Whoever rows looks to where they come from, and nobody to where they go.
      const looksTo = isStanding ? heading : heading + Math.PI;
      figure.heading = looksTo - turnToCamera * Math.sin(looksTo);
      if (isOver) {
        figure.position.y = boatHeights.floor + 0.2 + swell;
        figure.heading = 0.2;
        figure.perform(winners.includes(position) ? "CHEER" : "SULK");
        return true;
      }
      if (boat.staggerSteps > 4) {
        figure.perform(isStanding ? "STAGGER" : "DRIVE");
        return true;
      }
      if (isStanding) {
        const [helm = 0] = pawns[position]?.ride?.gauges ?? [];
        figure.speed = Math.abs(helm) * 3;
        figure.course = helm > 0 ? Math.PI / 2 : -Math.PI / 2;
        figure.perform("SURF");
        return true;
      }
      const { oars } = canal.readBoat(pawns, team);
      const oar = oars[bench === "LEFT" ? 0 : 1];
      figure.perform("ROW", MathUtils.clamp((oar + 1) / 2, 0, 1));
      return true;
    },
  };
}
