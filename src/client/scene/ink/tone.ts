/**
 * How far something steps back behind what matters. Its colors gather around the
 * color of the tone, but it keeps its shapes, its lines and its light.
 */
export interface Tone {
  /** What a surface of medium brightness looks like in the picture. */
  readonly color: string;
  /** From 0 for untouched to 1 for nothing but the tone */
  readonly strength: number;
  /** How much is left of the strokes in the half light, from 0 to 1 */
  readonly strokes: number;
  /** Whether its outlines are the soft ones, see `InkRenderer.softenLines`. */
  readonly isQuiet: boolean;
}

/** What is left of the contrast and of the own color with a full tone. */
const leastContrast = "0.34";
const leastOwnColor = "0.08";

export const toneVertexDeclaration = `
attribute vec4 inkTone;
flat varying vec4 inkToneIn;`;
export const toneVertexCode = "inkToneIn = inkTone;";

/**
 * Works on the light that arrives at the eye, not on the paint, because hard
 * shadows on calm paint would still be as busy as before.
 */
export const toneFragmentDeclaration = `
flat varying vec4 inkToneIn;
vec3 inkCalm(vec3 light) {
  const vec3 weights = vec3(0.2126, 0.7152, 0.0722);
  // Square roots are close enough to what the eye makes of brightness.
  float own = sqrt(dot(light, weights));
  vec3 tone = inkToneIn.rgb * inkToneIn.rgb;
  float middle = sqrt(dot(tone, weights));
  float level = middle + (own - 0.45) * ${leastContrast};
  level = max(level, 0.02);
  vec3 ownColor = light / max(own * own, 0.0001);
  vec3 toneColor = tone / max(middle * middle, 0.0001);
  vec3 calm = mix(toneColor, ownColor, ${leastOwnColor}) * level * level;
  return mix(light, calm, inkToneIn.a);
}`;
/** For light that is added to whatever is behind it. */
export const toneLightCode = "outgoingLight *= 1.0 - inkToneIn.a * 0.75;";
export const toneSurfaceCode = "outgoingLight = inkCalm(outgoingLight);";
