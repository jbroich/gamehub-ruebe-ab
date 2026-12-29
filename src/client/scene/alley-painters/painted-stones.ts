import {
  Color,
  DataTexture,
  Group,
  LinearFilter,
  type Material,
  Mesh,
  type Object3D,
  Vector2,
} from "three";
import type { Floor } from "../../../shared/minigames/alley-painters.ts";
import {
  findPattern,
  patternMeters,
  patternSize,
} from "../../minigames/alley-painters/patterns.ts";
import { cel, type Drawing } from "../ink/paint.ts";
import { addPart, addThing, layDown } from "../ink/parts.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import { createPanel } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

const pixelsPerMeter = 110;
/** One texture has four channels, and there are bare stones besides six colors. */
const [mostColors, textureCount] = [7, 2];
/** Pixels of a tile in the drawing of all patterns. */
const tilePixels = 128;

/** Round stones in rows, worn by whoever has ever run away through here. */
function drawStones(floor: Floor): Drawing {
  const [wide, deep] = [2 * floor.halfWidth, 2 * floor.halfDepth];
  return {
    width: Math.round(wide * pixelsPerMeter),
    height: Math.round(deep * pixelsPerMeter),
    draw(context) {
      const { between, pick } = createRandom(77);
      context.fillStyle = "#2f2a3a";
      context.fillRect(0, 0, this.width, this.height);
      const rows = Math.round(deep / 0.36);
      const high = this.height / rows;
      for (let row = 0; row < rows; row++) {
        let x = -between(0, 0.4) * pixelsPerMeter;
        while (x < this.width) {
          const stone = between(0.36, 0.56) * pixelsPerMeter;
          context.fillStyle = pick([
            "#7d7890",
            "#736e86",
            "#87829a",
            "#6c677e",
          ]);
          context.beginPath();
          context.roundRect(x + 3, row * high + 3, stone - 6, high - 6, 11);
          context.fill();
          // Worn down in the middle, where it catches some light.
          context.fillStyle = "#9a95ac";
          context.beginPath();
          const [left, top] = [x + stone * 0.24, row * high + high * 0.2];
          context.roundRect(left, top, stone * 0.34, high * 0.13, 4);
          context.fill();
          x += stone;
        }
      }
    },
  };
}

/** All patterns next to each other, dark on light. */
const drawnPatterns: Drawing = {
  width: 6 * tilePixels,
  height: tilePixels,
  draw(context) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, this.width, this.height);
    context.fillStyle = "#000000";
    for (let position = 0; position < 6; position++) {
      context.save();
      context.beginPath();
      context.rect(position * tilePixels, 0, tilePixels, tilePixels);
      context.clip();
      context.translate(position * tilePixels, 0);
      context.scale(tilePixels / patternSize, tilePixels / patternSize);
      context.fill(new Path2D(findPattern(position)));
      context.restore();
    }
  },
};

/**
 * Every square of the alley is a single pixel, so a new trail costs next to
 * nothing. The graphics card rounds the squares off, finds out whose color is the
 * strongest one at a place, and gives each a number of its own, so that the paint
 * gets an ink line all around like everything else.
 */
const paintShader = `
#include <color_fragment>
vec2 alleyPlace = vec2(vMapUv.x, 1.0 - vMapUv.y);
vec2 alleyMeters = alleyPlace * alleySize;
vec2 alleyWobble = vec2(
  sin(alleyMeters.y * 9.0 + 2.0 * sin(alleyMeters.x * 4.0)),
  sin(alleyMeters.x * 8.0 + 2.0 * sin(alleyMeters.y * 5.0))
) * 0.045;
vec4 alleyPaint = findPaint(alleyMeters + alleyWobble);
if (alleyPaint.a > 0.5) {
  float number = alleyPaint.a - 1.0;
  vec2 tile = clamp(fract(alleyMeters / ${patternMeters.toFixed(2)}), 0.02, 0.98);
  float mark = texture2D(paintPatterns, vec2((number + tile.x) / 6.0, 1.0 - tile.y)).r;
  float groove = smoothstep(0.02, 0.1, sampledDiffuseColor.g);
  vec3 wet = alleyPaint.rgb * mix(0.4, 1.0, mark) * mix(0.74, 1.0, groove);
  // The light comes from the front on the left, and thick paint has an edge.
  vec4 beyond = findPaint(alleyMeters + alleyWobble + vec2(-0.075, 0.075));
  if (abs(beyond.a - alleyPaint.a) > 0.5) wet = mix(wet, vec3(1.0), 0.34);
  diffuseColor.rgb = wet;
  paintNumber = 0.72 + 0.03 * number;
}`;

const paintFunctions = `
uniform sampler2D paintFirst, paintSecond, paintPatterns;
uniform vec3 paintColors[6];
uniform vec2 alleySize, alleyCells;
float paintNumber = 0.0;

// Four looks between the pixels are as good as sixteen at them.
vec4 readSmoothly(sampler2D cells, vec2 place) {
  vec2 point = place * alleyCells - 0.5;
  vec2 share = fract(point), corner = floor(point);
  vec2 left = 1.0 - share;
  vec2 w0 = left * left * left / 6.0;
  vec2 w1 = (4.0 - 6.0 * share * share + 3.0 * share * share * share) / 6.0;
  vec2 w2 = (4.0 - 6.0 * left * left + 3.0 * left * left * left) / 6.0;
  vec2 w3 = share * share * share / 6.0;
  vec2 near = w0 + w1, far = w2 + w3;
  vec2 from = (corner - 0.5 + w1 / near) / alleyCells;
  vec2 to = (corner + 1.5 + w3 / far) / alleyCells;
  return near.y * (near.x * texture2D(cells, from)
      + far.x * texture2D(cells, vec2(to.x, from.y)))
    + far.y * (near.x * texture2D(cells, vec2(from.x, to.y))
      + far.x * texture2D(cells, to));
}

// The color at a place in meters, and as alpha whose it is, or 0 for nobody.
vec4 findPaint(vec2 meters) {
  vec2 place = meters / alleySize;
  vec4 first = readSmoothly(paintFirst, place);
  vec4 second = readSmoothly(paintSecond, place);
  float most = first.r;
  vec4 found = vec4(0.0);
  if (first.g > most) { most = first.g; found = vec4(paintColors[0], 1.0); }
  if (first.b > most) { most = first.b; found = vec4(paintColors[1], 2.0); }
  if (first.a > most) { most = first.a; found = vec4(paintColors[2], 3.0); }
  if (second.r > most) { most = second.r; found = vec4(paintColors[3], 4.0); }
  if (second.g > most) { most = second.g; found = vec4(paintColors[4], 5.0); }
  if (second.b > most) { most = second.b; found = vec4(paintColors[5], 6.0); }
  return found;
}
`;

function replaceIn(code: string, place: string, replacement: string): string {
  if (!code.includes(place)) {
    throw new Error(`The shader does not contain "${place}"`);
  }
  return code.replace(place, () => replacement);
}

/** The stones of the alley, with all the paint on them. */
export class PaintedStones {
  readonly object: Object3D;
  readonly #floor: Floor;
  readonly #textures: readonly DataTexture[];
  #version = -1;

  /** @param colors Of everybody, in the order of the pawns. */
  constructor(
    { baker, materials }: Workshop,
    floor: Floor,
    colors: readonly string[],
  ) {
    this.#floor = floor;
    const { columns, rows, halfWidth, halfDepth } = floor;
    this.#textures = Array.from({ length: textureCount }, () => {
      const pixels = new Uint8Array(4 * columns * rows);
      const texture = new DataTexture(pixels, columns, rows);
      texture.minFilter = texture.magFilter = LinearFilter;
      return texture;
    });
    const plan = new Group();
    const drawing = drawStones(floor);
    const panel = createPanel(2 * halfWidth, 2 * halfDepth);
    const thing = addThing(plan);
    layDown(addPart(thing, panel, cel("#ffffff", { drawing })));
    this.object = materials.createGroup(baker.bake(plan));
    const [mesh] = this.object.children;
    if (!(mesh instanceof Mesh)) throw new Error("There have to be stones");
    // Nobody else has this drawing, so the material belongs to the alley alone.
    this.#teachPaint(mesh.material as Material, {
      paintFirst: this.#textures[0],
      paintSecond: this.#textures[1],
      paintPatterns: materials.textureOf(drawnPatterns),
      paintColors: Array.from(
        { length: mostColors - 1 },
        (_, position) => new Color(colors[position] ?? "#ffffff"),
      ),
      alleySize: new Vector2(2 * halfWidth, 2 * halfDepth),
      alleyCells: new Vector2(columns, rows),
    });
    this.update();
  }

  #teachPaint(material: Material, values: Readonly<Record<string, unknown>>) {
    const inked = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      inked.call(material, shader, renderer);
      for (const [name, value] of Object.entries(values)) {
        shader.uniforms[name] = { value };
      }
      const code = replaceIn(
        replaceIn(
          shader.fragmentShader,
          "#include <color_fragment>",
          paintShader,
        ),
        "vec4(inkNumbersIn.rgb, inkLight)",
        "vec4(inkNumbersIn.rg, paintNumber > 0.0 ? paintNumber : inkNumbersIn.b, inkLight)",
      );
      shader.fragmentShader = replaceIn(
        code,
        "void main() {",
        `${paintFunctions}\nvoid main() {`,
      );
    };
    material.customProgramCacheKey = () => "ink painted stones";
    material.addEventListener("dispose", () => {
      for (const texture of this.#textures) texture.dispose();
    });
  }

  /** Has to be called for every frame, and only does something if it has to. */
  update(): void {
    const { version, colors } = this.#floor;
    if (version === this.#version) return;
    this.#version = version;
    this.#textures.forEach((texture, number) => {
      const pixels = texture.image.data as Uint8Array;
      pixels.fill(0);
      colors.forEach((color, index) => {
        const channel = color - 4 * number;
        if (channel >= 0 && channel < 4) pixels[4 * index + channel] = 255;
      });
      texture.needsUpdate = true;
    });
  }
}
