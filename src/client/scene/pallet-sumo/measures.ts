import { palletSumo } from "../../../shared/minigames/pallet-sumo.ts";

/** Lengths in meters that several parts of the scene share. */

export const palletHalfWidth =
  (palletSumo.plankCount * palletSumo.plankWidth) / 2;
/** From the boards at the top to those at the bottom. */
export const palletHeight = 0.56;
export const waterY = -2.4;
/** The quay lies behind the basin, a bit lower than the pallet. */
export const quayZ = -9;
export const quayY = -0.7;
