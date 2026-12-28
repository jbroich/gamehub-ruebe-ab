import type { Area } from "../../../shared/map.ts";
import type { Position } from "../ink/parts.ts";
import type { Kind, Load, Tool, Wear } from "./vegetables.ts";

/** What somebody does as long as nothing happens on the board. */
export type Job =
  | "STAND"
  | "SELL"
  | "TALK"
  | "HAMMER"
  | "WELD"
  | "DIG"
  | "STIR"
  | "EAT"
  | "PLAY"
  | "ANGLE"
  | "GUARD"
  | "SLEEP"
  | "WALK";

export interface Neighbor {
  readonly kind: Kind;
  readonly job: Job;
  readonly at: Position;
  /** Where the face points to: 0 is south, towards the camera. */
  readonly turn: number;
  readonly wears?: readonly Wear[];
  readonly tool?: Tool;
  readonly load?: Load;
  /** Below an awning, where the lamps of the stall shine */
  readonly isLit?: boolean;
  /** Whoever walks turns around there. */
  readonly to?: Position;
}

const quarter = Math.PI / 2;

type District = Exclude<Area, "CANAL">;

/**
 * Who lives where. North of the canal nobody may stand in front of a pad, and
 * south of the pads only where the picture has room, see the tests.
 */
export const neighbors: Record<District, readonly Neighbor[]> = {
  MARKET: [
    {
      ...{
        kind: "POTATO",
        job: "SELL",
        isLit: true,
        at: [-6.85, 0.45, 1.85],
        turn: 0,
      },
      ...{ wears: ["CAP"], tool: "CLEAVER" },
    },
    {
      ...{
        kind: "BEET",
        job: "SELL",
        isLit: true,
        at: [6.4, 0.45, 2.15],
        turn: 0,
      },
      wears: ["HEADSCARF"],
    },
    {
      ...{ kind: "RADISH", job: "TALK", at: [-7.35, 0, 3.4], turn: 2.6 },
      tool: "BAG",
    },
    { kind: "GARLIC", job: "STAND", at: [-6.45, 0, 3.3], turn: -2.5 },
    {
      ...{
        kind: "PUMPKIN",
        job: "GUARD",
        isLit: true,
        at: [-1.75, 0.9, -4.55],
        turn: 0,
      },
      ...{ wears: ["CAP"], tool: "HOOK" },
    },
    {
      ...{ kind: "CARROT", job: "STAND", at: [-8.6, 0.9, -3.95], turn: 0.5 },
      ...{ wears: ["HELMET"], load: "CRATE" },
    },
    { kind: "PEA_POD", job: "TALK", at: [2.5, 0, 0.55], turn: -0.9 },
    {
      ...{ kind: "MUSHROOM", job: "TALK", at: [0.55, 0, 0.5], turn: 0.8 },
      tool: "MUG",
    },
    {
      ...{ kind: "POTATO", job: "ANGLE", at: [-7.6, 0, 6.95], turn: 0.7 },
      ...{ wears: ["BEANIE"], tool: "ROD" },
    },
    {
      ...{ kind: "GARLIC", job: "ANGLE", at: [-5, 0, 6.95], turn: -0.6 },
      ...{ wears: ["STRAW_HAT"], tool: "ROD" },
    },
    {
      ...{ kind: "RADISH", job: "STAND", at: [4.4, 0, 6.9], turn: 0.5 },
      tool: "BAG",
    },
    { kind: "BEET", job: "TALK", at: [5.2, 0, 6.95], turn: -0.6 },
  ],
  COLD_STORE: [
    {
      ...{ kind: "PUMPKIN", job: "GUARD", at: [-18, 0, -2.2], turn: 0 },
      ...{ wears: ["BEANIE"], tool: "HOOK" },
    },
    {
      ...{ kind: "POTATO", job: "WALK", at: [-21.6, 0, -1.1], turn: 0 },
      ...{ to: [-17.5, 0, -1.1], wears: ["BEANIE"], load: "ICE" },
    },
    {
      ...{ kind: "BEET", job: "HAMMER", at: [-22.45, 0, 0.45], turn: 2.9 },
      ...{ wears: ["CAP"], tool: "HAMMER" },
    },
    {
      ...{ kind: "CARROT", job: "STAND", at: [-25.6, 0, -1.5], turn: 0.6 },
      ...{ wears: ["CAP"], tool: "CLIPBOARD" },
    },
    {
      ...{ kind: "MUSHROOM", job: "ANGLE", at: [-22.4, 0, 6.95], turn: 0.6 },
      tool: "ROD",
    },
    { kind: "RADISH", job: "TALK", at: [-18.3, 0, 6.95], turn: 0.7 },
    {
      ...{ kind: "PEA_POD", job: "TALK", at: [-17.4, 0, 6.95], turn: -0.7 },
      ...{ wears: ["BEANIE"], tool: "MUG" },
    },
  ],
  PORT: [
    {
      ...{ kind: "POTATO", job: "WALK", at: [15, 0, -0.15], turn: 0 },
      ...{ to: [18.6, 0, -0.15], wears: ["HELMET"], load: "CRATE" },
    },
    {
      ...{ kind: "PUMPKIN", job: "WALK", at: [24.2, 0, -0.2], turn: 0 },
      ...{ to: [19.5, 0, -0.2], wears: ["HELMET"], load: "SACK" },
    },
    {
      ...{ kind: "PEA_POD", job: "TALK", at: [22.3, 0, 1.7], turn: 0.3 },
      ...{ wears: ["HELMET"], tool: "CLIPBOARD" },
    },
    { kind: "GARLIC", job: "SLEEP", at: [12.5, 1.36, -0.55], turn: 0 },
    {
      ...{ kind: "BEET", job: "ANGLE", at: [16.1, 0, 6.95], turn: -0.7 },
      ...{ wears: ["HELMET"], tool: "ROD" },
    },
    {
      ...{ kind: "POTATO", job: "ANGLE", at: [20.2, 0, 6.95], turn: 0.6 },
      ...{ wears: ["STRAW_HAT"], tool: "ROD" },
    },
    {
      ...{ kind: "RADISH", job: "STAND", at: [18.6, 0, 2.9], turn: -1.1 },
      ...{ wears: ["CAP"], load: "FISH" },
    },
  ],
  GREENHOUSE: [
    {
      ...{ kind: "POTATO", job: "DIG", at: [-21.6, 0, 21], turn: 1.3 },
      ...{ wears: ["STRAW_HAT"], tool: "RAKE" },
    },
    {
      ...{ kind: "RADISH", job: "DIG", at: [-19, 0, 21.9], turn: 0.9 },
      ...{ wears: ["STRAW_HAT"], tool: "RAKE" },
    },
    {
      ...{ kind: "PUMPKIN", job: "GUARD", at: [-11.55, 0, 14.2], turn: 0 },
      ...{ wears: ["CAP"], tool: "HOOK" },
    },
    {
      ...{ kind: "MUSHROOM", job: "STAND", at: [-21.3, 0, 23.2], turn: 0.3 },
      ...{ wears: ["HEADSCARF"], load: "CRATE" },
    },
    {
      ...{ kind: "CARROT", job: "HAMMER", at: [-27.6, 0, 17.6], turn: -1.9 },
      wears: ["STRAW_HAT"],
    },
    { kind: "GARLIC", job: "DIG", at: [-17.3, 0, 22.8], turn: 0.2 },
    {
      ...{ kind: "BEET", job: "TALK", at: [-14.9, 0, 22.8], turn: -0.5 },
      ...{ wears: ["HEADSCARF"], tool: "BAG" },
    },
  ],
  FOOD_ALLEY: [
    {
      ...{
        kind: "PUMPKIN",
        job: "STIR",
        isLit: true,
        at: [-8, 0.6, 14.5],
        turn: 0,
      },
      ...{ wears: ["COOK"], tool: "SPOON" },
    },
    {
      ...{
        kind: "POTATO",
        job: "SELL",
        isLit: true,
        at: [-4.4, 0.6, 14.2],
        turn: 0,
      },
      ...{ wears: ["HEADSCARF"], tool: "CLEAVER" },
    },
    {
      ...{
        kind: "BEET",
        job: "STIR",
        isLit: true,
        at: [4.9, 0.6, 14.2],
        turn: 0,
      },
      ...{ wears: ["COOK"], tool: "SPOON" },
    },
    {
      ...{
        kind: "RADISH",
        job: "SELL",
        isLit: true,
        at: [8.3, 0.6, 14.5],
        turn: 0,
      },
      ...{ wears: ["CAP"], tool: "MUG" },
    },
    {
      ...{ kind: "CARROT", job: "STAND", at: [5.5, 0, 15.75], turn: -1.2 },
      tool: "BAG",
    },
    {
      ...{ kind: "MUSHROOM", job: "STAND", at: [6.25, 0, 15.7], turn: -1.4 },
    },
    {
      ...{ kind: "GARLIC", job: "TALK", at: [6.95, 0, 15.65], turn: -0.7 },
      wears: ["BEANIE"],
    },
    {
      ...{ kind: "PEA_POD", job: "TALK", at: [-8.9, 0, 15.95], turn: 2.2 },
      wears: ["CAP"],
    },
    {
      ...{ kind: "RADISH", job: "STAND", at: [-6.6, 0, 15.8], turn: -2.2 },
      tool: "BAG",
    },
    {
      ...{ kind: "CARROT", job: "STIR", at: [0, 0.3, 21.75], turn: 0 },
      ...{ wears: ["COOK"], tool: "SPOON" },
    },
    {
      ...{
        kind: "GARLIC",
        job: "SELL",
        isLit: true,
        at: [-9.15, 0.45, 22.35],
        turn: 0,
      },
      ...{ wears: ["CAP"], tool: "CLEAVER" },
    },
    {
      ...{
        kind: "POTATO",
        job: "SELL",
        isLit: true,
        at: [7.42, 0.45, 22.35],
        turn: 0,
      },
      wears: ["HEADSCARF"],
    },
    {
      ...{ kind: "RADISH", job: "EAT", at: [-4.7, 0.34, 21.95], turn: 0.2 },
      tool: "MUG",
    },
    { kind: "PUMPKIN", job: "TALK", at: [-3.55, 0.34, 21.95], turn: 0.3 },
    {
      ...{ kind: "PEA_POD", job: "EAT", at: [-2.45, 0.34, 21.95], turn: -0.4 },
      ...{ wears: ["BEANIE"], tool: "MUG" },
    },
    {
      ...{ kind: "BEET", job: "PLAY", at: [2.6, 0.34, 21.95], turn: 0.3 },
      ...{ wears: ["CAP"], tool: "CARDS" },
    },
    {
      ...{ kind: "POTATO", job: "PLAY", at: [4, 0.34, 21.95], turn: -0.3 },
      ...{ wears: ["BEANIE"], tool: "CARDS" },
    },
    {
      ...{ kind: "MUSHROOM", job: "STAND", at: [3.3, 0.34, 23.45], turn: 3.1 },
    },
    {
      ...{ kind: "GARLIC", job: "TALK", at: [5.75, 0, 21.2], turn: 0.6 },
      tool: "MUG",
    },
  ],
  SCRAPYARD: [
    {
      ...{ kind: "POTATO", job: "WELD", at: [12.35, 0, 20.35], turn: quarter },
      ...{ wears: ["MASK"], tool: "TORCH" },
    },
    {
      ...{ kind: "BEET", job: "HAMMER", at: [21.75, 0, 22.1], turn: -1.4 },
      ...{ wears: ["HELMET"], tool: "HAMMER" },
    },
    {
      ...{ kind: "CARROT", job: "TALK", at: [23.4, 0, 15.05], turn: 2.4 },
      wears: ["HELMET"],
    },
    {
      ...{ kind: "PUMPKIN", job: "WALK", at: [13.6, 0, 21.5], turn: 0 },
      ...{ to: [17.6, 0, 21.5], wears: ["CAP"], load: "SACK" },
    },
    { kind: "RADISH", job: "SLEEP", at: [18.5, 2.44, 13.65], turn: 0 },
    {
      ...{ kind: "GARLIC", job: "DIG", at: [22.75, 0, 21.5], turn: 0.9 },
      ...{ wears: ["BEANIE"], tool: "HOOK" },
    },
    {
      ...{ kind: "MUSHROOM", job: "TALK", at: [26.7, 0, 17.3], turn: -0.6 },
      ...{ wears: ["CAP"], tool: "MUG" },
    },
  ],
};
