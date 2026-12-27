import { gang } from "../../shared/gang.ts";
import type { FigureName } from "../scene/figures/cast.ts";

/** By these, everybody finds a figure again: on its card, name and marker. */
const colors: Readonly<Record<FigureName, string>> = {
  KNARZ: "#c98a3a",
  ZUNDER: "#e5341c",
  BARON: "#a06ccb",
  SPLITTER: "#7da33c",
  LOCKE: "#5fd0c5",
  KOLBEN: "#f2b61a",
};

/** How a portrait looks around the face. */
export interface PortraitLook {
  readonly skin: string;
  readonly background: string;
  /** Compared to the width of the portrait. */
  readonly trunkWidth: number;
  /** Of her perm, which is half of what makes Locke Locke. */
  readonly curls?: string;
}

export const portraitLooks: Readonly<Record<FigureName, PortraitLook>> = {
  KNARZ: { skin: "#cf8a2e", background: "#7a4a16", trunkWidth: 1.1 },
  ZUNDER: { skin: "#d92a1a", background: "#ef7d4a", trunkWidth: 0.94 },
  BARON: { skin: "#74408f", background: "#b98ad6", trunkWidth: 0.8 },
  SPLITTER: { skin: "#cfdc8c", background: "#6b9a35", trunkWidth: 0.7 },
  LOCKE: {
    skin: "#ece6c6",
    background: "#1f6b6e",
    trunkWidth: 0.86,
    curls: "#fbf6e4",
  },
  KOLBEN: { skin: "#f0bd17", background: "#74842c", trunkWidth: 0.9 },
};

/** @param character By the position in `gang`, like everywhere in here. */
export function characterNameOf(character: number): FigureName {
  const member = gang[character];
  if (!member) throw new Error(`There is no character ${character}`);
  return member.id;
}

export function colorOf(character: number): string {
  return colors[characterNameOf(character)];
}
