/**
 * The characters everybody chooses from. They differ in their looks only. Which
 * figure of a game is which of them is a matter of the players, so neither the
 * board nor any contest knows this list.
 */
export const gang = [
  { id: "KNARZ", name: "Knarz", vegetable: "Zwiebel" },
  { id: "ZUNDER", name: "Zunder", vegetable: "Chili" },
  { id: "BARON", name: "Baron", vegetable: "Aubergine" },
  { id: "SPLITTER", name: "Splitter", vegetable: "Lauch" },
  { id: "LOCKE", name: "Locke", vegetable: "Blumenkohl" },
  { id: "KOLBEN", name: "Kolben", vegetable: "Mais" },
] as const;
