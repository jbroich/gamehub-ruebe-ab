/**
 * Lines are found in two steps instead of one search in all directions, which
 * would need more than 160 looks per pixel: first every pixel learns the
 * distance to the next edge in its own row, then the last step combines the
 * rows. Red stands for edges between things, green for edges inside of one, and
 * blue for the two things that have to stand out. Alpha stands for edges between two
 * quiet things, if there are any, see `InkRenderer.softenLines`.
 */

/** How far lines reach at most, in pixels. Thicker lines would be cut off. */
const reach = 8;
/** Distances are stored in one byte, this one means that no edge is near. */
const farAway = 15;

export const screenVertexShader = `
varying vec2 place;
void main() {
  place = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Marks each pixel next to another thing, another part or a sharp bend. */
export const edgeShader = `
varying vec2 place;
uniform sampler2D numbers, normals;
uniform vec2 resolution;
uniform float outstanding, second, mostQuiet;

void main() {
  vec4 own = texture2D(numbers, place);
  vec3 ownNormal = texture2D(normals, place).rgb;
  vec2 edges = vec2(0.0);
  float quietEdge = 0.0;
  for (int side = 0; side < 4; side++) {
    vec2 step = (
      side == 0 ? vec2(1, 0) :
      side == 1 ? vec2(-1, 0) :
      side == 2 ? vec2(0, 1) : vec2(0, -1)
    ) / resolution;
    vec4 other = texture2D(numbers, place + step);
    if (abs(own.b - other.b) > 0.002) {
      if (max(own.b, other.b) < mostQuiet) quietEdge = 1.0;
      else edges.x = 1.0;
    } else if (
      distance(own.rg, other.rg) > 0.003 ||
      distance(texture2D(normals, place + step).rgb, ownNormal) > 0.5
    ) edges.y = 1.0;
  }
  float isOutstanding = 1.0 - step(0.002, abs(own.b - outstanding));
  // Half as much says that it is the second one.
  if (abs(own.b - second) < 0.002) isOutstanding = 0.5;
  gl_FragColor = vec4(edges, isOutstanding, quietEdge);
}`;

/** Distance to the next edge in the same row. */
export const rowDistanceShader = `
varying vec2 place;
uniform sampler2D edges;
uniform vec2 resolution;

void main() {
  vec4 nearest = vec4(${farAway}.0);
  float nearestSecond = ${farAway}.0;
  for (int x = -${reach}; x <= ${reach}; x++) {
    vec4 found = texture2D(edges, place + vec2(float(x), 0.0) / resolution);
    float away = abs(float(x));
    if (found.x > 0.5) nearest.x = min(nearest.x, away);
    if (found.y > 0.5) nearest.y = min(nearest.y, away);
    if (found.z > 0.75) nearest.z = min(nearest.z, away);
    else if (found.z > 0.25) nearestSecond = min(nearestSecond, away);
    if (found.w > 0.5) nearest.w = min(nearest.w, away);
  }
  // Two distances share one byte.
  gl_FragColor = nearest / ${farAway}.0;
  gl_FragColor.z = (nearest.z + 16.0 * nearestSecond) / 255.0;
}`;

/**
 * Draws lines and hatching over the colors. The noise makes both wobble like
 * drawn by hand. All its numbers belong to a picture 1440 pixels high, `scale`
 * converts them.
 */
export const inkShader = `
varying vec2 place;
uniform sampler2D colors, numbers, normals, rowDistances;
uniform vec2 resolution;
uniform float scale, outerWidth, innerWidth, rimWidth, secondRimWidth;
uniform float mostQuiet, quietWidth, quietStrength;
uniform vec3 ink, rim, secondRim;

float randomAt(vec2 point) {
  return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
}

float noiseAt(vec2 point) {
  vec2 cell = floor(point), inside = fract(point);
  inside = inside * inside * (3.0 - 2.0 * inside);
  return mix(
    mix(randomAt(cell), randomAt(cell + vec2(1, 0)), inside.x),
    mix(randomAt(cell + vec2(0, 1)), randomAt(cell + vec2(1, 1)), inside.x),
    inside.y
  );
}

void main() {
  vec2 point = place * resolution / scale;
  vec2 wobble = vec2(noiseAt(point / 34.0), noiseAt(point / 34.0 + 71.0)) - 0.5;
  vec2 source = place + wobble * 3.2 * scale / resolution;

  vec4 nearest = vec4(99.0);
  float nearestSecond = 99.0;
  for (int y = -${reach}; y <= ${reach}; y++) {
    float row = float(y);
    vec4 inRow = texture2D(
      rowDistances, source + vec2(0.0, row) / resolution
    ) * ${farAway}.0;
    if (inRow.x < 14.5) nearest.x = min(nearest.x, length(vec2(inRow.x, row)));
    if (inRow.y < 14.5) nearest.y = min(nearest.y, length(vec2(inRow.y, row)));
    float both = floor(inRow.z * 255.0 / ${farAway}.0 + 0.5);
    float inSecond = floor(both / 16.0);
    float inFirst = both - inSecond * 16.0;
    if (inFirst < 14.5) nearest.z = min(nearest.z, length(vec2(inFirst, row)));
    if (inSecond < 14.5) {
      nearestSecond = min(nearestSecond, length(vec2(inSecond, row)));
    }
    if (inRow.w < 14.5) nearest.w = min(nearest.w, length(vec2(inRow.w, row)));
  }
  float outer = outerWidth * scale * mix(0.62, 1.25, noiseAt(point / 60.0 + 9.0));
  float inner = innerWidth * scale;
  float innerLine = clamp(inner - 0.5 - nearest.y, 0.0, 1.0);
  if (texture2D(numbers, source).b < mostQuiet) innerLine *= quietStrength;
  float line = max(
    max(clamp(outer - 0.5 - nearest.x, 0.0, 1.0), innerLine),
    clamp(outer * quietWidth - 0.5 - nearest.w, 0.0, 1.0) * quietStrength
  );

  // Only the half light between light and shadow is hatched.
  float light = texture2D(numbers, source).a;
  float isHalfLight = step(0.2, light) * step(light, 0.75);
  float slant = point.x + point.y * 0.82 + noiseAt(point / 22.0) * 7.0;
  float stripe = abs(fract(slant / 11.0) - 0.5) * 2.0;
  // Weaker strokes are not only lighter, but thinner as well.
  float strength = texture2D(normals, source).a;
  float thinness = mix(0.2, 0.0, strength);
  float hatching = isHalfLight * 0.85 * strength *
    smoothstep(0.52 + thinness, 0.66 + thinness, stripe);

  // Outside of its ink line, whatever has to stand out gets a light rim, like a
  // figure that was cut out of paper. Nothing of that is on the figure itself.
  float edge = outer * 0.8 - 0.5;
  float reachable = ${reach}.0 - 0.5;
  float isRim = clamp(nearest.z - edge, 0.0, 1.0) *
    clamp(min(edge + rimWidth * scale, reachable) - nearest.z, 0.0, 1.0);
  // The first one is never covered by the light around the second one.
  float isSecondRim = clamp(nearestSecond - edge, 0.0, 1.0) *
    clamp(min(edge + secondRimWidth * scale, reachable) - nearestSecond, 0.0, 1.0) *
    clamp(nearest.z - edge, 0.0, 1.0);

  vec3 color = texture2D(colors, source).rgb;
  vec3 drawn = mix(color, ink, max(line, hatching));
  drawn = mix(drawn, secondRim, isSecondRim);
  gl_FragColor = vec4(mix(drawn, rim, isRim), 1.0);
  #include <colorspace_fragment>
}`;
