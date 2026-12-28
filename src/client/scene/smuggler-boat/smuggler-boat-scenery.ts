import { Group, MathUtils, Vector3 } from "three";
import {
  benchPlaces,
  type Canal,
  findBench,
} from "../../../shared/minigames/smuggler-boat.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { placeOn } from "../../../shared/vehicle.ts";
import { poseOar, pullSteps } from "../../minigames/smuggler-boat/oars.ts";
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
import { Boat, boatHeights, boatPaints } from "./boat.ts";
import { Lock, Trail } from "./lock.ts";
import { buildQuays } from "./quays.ts";
import { TimingRing } from "./timing-ring.ts";

export const fieldOfView = 34;

/** From the own boat to the middle of the picture. */
const lookAhead = 1.9;
export function createGameShot(x: number): Shot {
  return {
    // So far to the front that the cards of the players end below the water.
    position: [x + lookAhead, 6.7, 12.1],
    target: [x + lookAhead, 0.45, 0.65],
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
  readonly ring: TimingRing;
  /** How fast it looks, which changes less suddenly than how fast it is. */
  speed: number;
  leap: number;
  /** The last stroke of everybody that has already splashed. */
  readonly seenSteps: number[];
  togetherAt: number;
  togetherStep: number | undefined;
}

function createScenery(workshop: Workshop, canal: Canal): Scenery {
  const { baker, materials, camera, cast, own } = workshop;
  const { crews } = canal.details;
  const place = new Group();
  buildQuays(place);
  const cellOf = ({ x }: Vector3) => String(Math.round(x / 14));
  const surroundings = materials.createGroup(baker.bake(place, { cellOf }));

  const pieces = new Pieces();
  const crafts: Craft[] = boatPaints.map((paint, team) => ({
    model: new Boat(pieces, paint, crews[team]?.length ?? 2),
    trail: new Trail(pieces),
    ring: new TimingRing(pieces),
    speed: 0,
    leap: 0,
    seenSteps: [],
    togetherAt: -1,
    togetherStep: undefined,
  }));
  const lock = new Lock(pieces);
  const drops = new Debris(pieces, {
    shapes: [puff(0.09, "#d6ebe4"), puff(0.06, "#8fc0c8")],
    count: 70,
    life: 0.75,
    gravity: 13,
    size: [1, 0.6],
  });
  const foam = new Debris(pieces, {
    shapes: [cloud(0.16, "#a9d0d0"), cloud(0.12, "#d6ebe4")],
    count: 30,
    life: 0.6,
    gravity: 0,
    size: [0.6, 1.6],
    lowest: -1,
    spin: 0.05,
  });
  pieces.bake(baker, materials);

  const framing = { center: new Vector3(), extent: 13, lineScale: 1.05 };
  const blade = new Vector3();
  const ownSeat = own < 0 ? undefined : findBench(canal.details, own);
  let beat = 0;

  function showCraft(
    craft: Craft,
    pawns: readonly Pawn[],
    team: number,
    step: number,
    seconds: number,
  ): void {
    const pawn = canal.leadOf(pawns, team);
    if (!pawn) return;
    const { model, ring, trail, seenSteps } = craft;
    const { strokes, togetherAt } = canal.readBoat(pawns, team);
    const poses = strokes.map((stroke) => poseOar(stroke, step));
    if (togetherAt !== craft.togetherAt) {
      const isNews = togetherAt > craft.togetherAt && seconds > 0;
      craft.togetherAt = togetherAt;
      if (isNews) {
        craft.togetherStep = step;
        craft.leap = 1;
      }
    }
    craft.leap *= Math.exp(-5.5 * seconds);
    craft.speed +=
      (pawn.velocityX - craft.speed) * (1 - Math.exp(-9 * seconds));
    model.body.position.set(pawn.x, 0, pawn.z);
    model.body.rotation.y = Math.PI / 2;
    model.show({
      oars: poses.map(({ oar }) => oar),
      depths: poses.map(({ depth }) => depth),
      speed: craft.speed,
      leap: craft.leap,
      beat: beat + team * 1.7,
    });
    const strength = MathUtils.clamp((craft.speed - 1.2) / 2.6, 0, 1);
    trail.show(pawn.x, pawn.z, strength, beat + team * 0.4);
    // Two rings next to each other would only be confusing.
    if (ownSeat && ownSeat.team !== team) ring.hide();
    else {
      const stroke = strokes[ownSeat?.bench ?? 0];
      ring.show(pawn, step, stroke, craft.togetherStep);
    }
    if (seconds === 0) return;
    model.body.updateMatrixWorld(true);
    strokes.forEach((stroke, bench) => {
      if (!stroke || stroke.step === seenSteps[bench]) return;
      seenSteps[bench] = stroke.step;
      if (step - stroke.step > pullSteps) return;
      model.findBlade(bench, blade);
      const { quality } = stroke;
      const count = { GOOD: 9, FAIR: 5, POOR: 3 }[quality];
      const height = { GOOD: 4.2, FAIR: 3, POOR: 2 }[quality];
      drops.burst([blade.x, 0.1, blade.z], count, [-1.5, height, 0], 1.4);
      if (quality !== "POOR") {
        foam.burst([blade.x, 0.02, blade.z], 2, [-1.6, 0, 0], 0.5);
      }
    });
    if (craft.togetherStep === step) {
      drops.burst([pawn.x + 1.6, 0.2, pawn.z], 14, [2, 4, 0], 2.4);
      if (!ownSeat || ownSeat.team === team) camera.shake(0.035);
    }
  }

  return {
    objects: [surroundings, pieces.object],
    framing,
    // A ring on the water would only be in the way of the other ones.
    markerSize: 0,
    hasOwnTeamRings: () => true,

    shotFor({ phase, pawns, winners }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      if (phase === "RANKING" && winner !== undefined) {
        const { team } = findBench(canal.details, winner);
        const { x = 0, z = 0 } = canal.leadOf(pawns, team) ?? {};
        return {
          position: [x + 2.4, 2.9, z + 7.2],
          target: [x - 1.5, 1, z - 0.4],
          pace: 2.6,
        };
      }
      const places = crews.map((_, team) => canal.leadOf(pawns, team)?.x ?? 0);
      const [first, last] = [Math.max(...places), Math.min(...places)];
      const x = places[ownSeat?.team ?? -1] ?? first;
      // The camera gives way a bit, so that both boats are in the picture.
      const shift = MathUtils.clamp((first + last - 2 * x) * 0.45, -2.2, 2.2);
      const shot = createGameShot(x + shift);
      return { ...shot, pace: phase === "PLAYING" ? 6 : 3 };
    },

    advance({ pawns, step, phase }, seconds) {
      beat += seconds;
      crafts.forEach((craft, team) => {
        showCraft(craft, pawns, team, step, seconds);
        if (phase === "RANKING") craft.ring.hide();
      });
      lock.show(canal.readGate(pawns), beat);
      framing.center.set(camera.target.x, 0.5, 0);
      drops.advance(seconds);
      foam.advance(seconds);
    },

    direct(figure, position, { pawns, phase, winners, step }) {
      const { team, bench } = findBench(canal.details, position);
      const craft = crafts[team];
      const boat = canal.leadOf(pawns, team);
      const name = cast[position];
      if (!craft || !boat || !name) return false;
      const { x, z } = placeOn(boat, benchPlaces[bench] ?? 0);
      const isOver = phase === "RANKING";
      const lift = seatHeightOf(name, minigameScale[name]);
      const swell = craft.model.body.position.y;
      figure.position.set(x, boatHeights.bench - lift + swell + 0.16, z);
      figure.speed = 0;
      // Whoever rows looks to where they come from.
      const looksTo = Math.PI * 1.5;
      figure.heading = looksTo - turnToCamera * Math.sin(looksTo);
      if (isOver) {
        figure.position.y = boatHeights.floor + 0.2 + swell;
        figure.heading = 0.2;
        figure.perform(winners.includes(position) ? "CHEER" : "SULK");
        return true;
      }
      const { strokes } = canal.readBoat(pawns, team);
      const { oar } = poseOar(strokes[bench], step);
      figure.perform("ROW", MathUtils.clamp((oar + 1) / 2, 0, 1));
      return true;
    },
  };
}
