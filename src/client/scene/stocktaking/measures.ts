import { stocktaking } from "../../../shared/minigames/stocktaking.ts";

/** Lengths in meters that several parts of the scene share. */

/** Above everybody's head, or the best places would hide the shelf. */
export const shelfY = 1.78;
export const boardHeight = 1.36;
export const shelfTop = shelfY + stocktaking.boardCount * boardHeight;
/** Where the goods stand, and the shutter in front of them. */
export const goodsZ = -3.6;
export const shelfDepth = 0.95;
export const shutterZ = goodsZ + shelfDepth / 2 + 0.12;
export const wallZ = goodsZ - shelfDepth / 2 - 0.1;
export const boxHeight = 0.55;
/** Large enough to be recognized from where the camera is. */
export const goodSize = 1.24;
