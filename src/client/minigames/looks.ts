import type { CharacterName } from "../characters.ts";

/** How a portrait looks around the face. */
export interface PortraitLook {
  readonly skin: string;
  readonly background: string;
  /** Compared to the width of the portrait. */
  readonly trunkWidth: number;
  /** Of her perm, which is half of what makes Locke Locke. */
  readonly curls?: string;
}

export const portraitLooks: Readonly<Record<CharacterName, PortraitLook>> = {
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
