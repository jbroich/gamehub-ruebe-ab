import type { Drawing } from "../ink/paint.ts";

/** Light that gets weaker in hard steps, as somebody with a brush would do it. */
export const glow: Drawing = {
  width: 128,
  height: 128,
  draw(context) {
    const rings = [
      [62, "#262626"],
      [47, "#505050"],
      [32, "#868686"],
      [17, "#c8c8c8"],
    ] as const;
    context.fillStyle = "#000000";
    context.fillRect(0, 0, 128, 128);
    for (const [radius, color] of rings) {
      context.fillStyle = color;
      context.beginPath();
      context.arc(64, 64, radius, 0, 7);
      context.fill();
    }
  },
};
