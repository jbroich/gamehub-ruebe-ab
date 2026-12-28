import type { Bone } from "three";
import { hasFallen } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import { teamLooks } from "../../minigames/team-looks.ts";
import type { Figure } from "../figures/figure.ts";
import { buildTeamRing } from "./marker.ts";
import type { Workshop } from "./minigame-scene.ts";
import { hidePiece, Pieces } from "./pieces.ts";
import { Scarf } from "./scarf.ts";

/** What a game does without, because it has something of its own. */
export interface TeamSignChoice {
  readonly hasScarves: boolean;
  /** Compared to a body. 0 for whoever does not stand on the ground. */
  readonly ringSizeOf: (position: number) => number;
}

/** Everything that says who belongs to whom: a ring below, and a scarf. */
export class TeamSigns {
  /** Belongs into the scene. */
  readonly object;
  readonly #members: readonly {
    readonly position: number;
    readonly ring: Bone | undefined;
    readonly ringSize: number;
    readonly scarf: Scarf | undefined;
  }[];
  #beat = 0;

  /** @param teamOf The number of the team, or -1, by the position of the pawn. */
  constructor(
    { baker, materials, cast }: Workshop,
    teamOf: (position: number) => number,
    { hasScarves, ringSizeOf }: TeamSignChoice,
  ) {
    const pieces = new Pieces();
    this.#members = cast.flatMap((name, position) => {
      const team = teamOf(position);
      const look = teamLooks[team];
      if (!look) return [];
      const ringSize = ringSizeOf(position);
      const ring = ringSize
        ? pieces.add((piece) => buildTeamRing(piece, look, team))
        : undefined;
      const scarf = hasScarves ? new Scarf(pieces, name, look) : undefined;
      return [{ position, ring, ringSize, scarf }];
    });
    pieces.bake(baker, materials);
    this.object = pieces.object;
  }

  /**
   * Has to be called for every frame, once everybody is where they belong.
   * @param groundOf How high the ground below somebody is.
   */
  advance(
    { pawns }: Moment,
    figures: readonly Figure[],
    groundOf: (position: number) => number,
    seconds: number,
  ): void {
    this.#beat += seconds;
    for (const { position, ring, ringSize, scarf } of this.#members) {
      const pawn = pawns[position];
      const figure = figures[position];
      if (!pawn || !figure) continue;
      scarf?.wear(figure, this.#beat);
      if (!ring) continue;
      if (hasFallen(pawn)) {
        hidePiece(ring);
        continue;
      }
      ring.scale.set(ringSize, 1, ringSize);
      // Not every figure is exactly where its pawn is, such as two on one magnet.
      const { x, z } = figure.position;
      ring.position.set(x, groundOf(position), z);
    }
  }
}
