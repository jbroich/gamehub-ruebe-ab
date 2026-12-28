import { packPawn, type Snapshot } from "../shared/messages.ts";
import type { Room } from "./room.ts";

/** A page that shows a room without a pawn of its own, such as during a duel. */
export class Onlooker {
  readonly room: Room;
  #sentStep: number | undefined;

  constructor(room: Room) {
    this.room = room;
  }

  /** Whoever only watches cannot do anything. */
  receive(): void {}

  close(): void {}

  /** Returns nothing if the page already knows the latest step. */
  takeSnapshot(): Snapshot | undefined {
    const { step, pawns } = this.room;
    if (step === this.#sentStep) return undefined;
    this.#sentStep = step;
    return { type: "SNAPSHOT", step, pawns: pawns.map(packPawn) };
  }
}
