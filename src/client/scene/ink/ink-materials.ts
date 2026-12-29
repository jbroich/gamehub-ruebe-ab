import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  GreaterDepth,
  Group,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  NormalBlending,
  ShaderChunk,
  type Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from "three";
import type { Batch } from "./baker.ts";
import type { Drawing } from "./paint.ts";
import {
  toneFragmentDeclaration,
  toneLightCode,
  toneSurfaceCode,
  toneVertexCode,
  toneVertexDeclaration,
} from "./tone.ts";

/** Fails loudly if a new version of three.js no longer contains the place. */
function replaceIn(code: string, place: string, replacement: string): string {
  if (!code.includes(place)) {
    throw new Error(`The shader of three.js does not contain "${place}"`);
  }
  return code.replace(place, () => replacement);
}

const litToonLighting = replaceIn(
  ShaderChunk.lights_toon_pars_fragment,
  "* directLight.color;",
  `* directLight.color;
  inkLight = max(inkLight, irradiance.g / directionalLights[0].color.g);`,
);

type Writer = "CEL" | "FLAT" | "DECAL";

/**
 * What each material writes next to its color: see `ink-renderer.ts`. The alpha
 * of the normal says how strong the strokes in the half light are.
 */
const inkOutputs: Record<Writer, string> = {
  CEL: `
    inkNumbersOut = vec4(inkNumbersIn.rgb, inkLight);
    inkNormalOut = vec4(normal * 0.5 + 0.5, inkNumbersIn.a);`,
  FLAT: `
    inkNumbersOut = vec4(inkNumbersIn.rgb, 1.0);
    inkNormalOut = vec4(0.5, 0.5, 1.0, 1.0);`,
  // Decals are blended. With alpha 0, the surface below keeps its numbers, its
  // light and its normal, so that a decal gets no outline.
  DECAL: `
    inkNumbersOut = vec4(0.0);
    inkNormalOut = vec4(0.0);`,
};

/** Lets a material of three.js write everything the ink lines need in one go. */
export function writeInk<Kind extends Material>(
  material: Kind,
  options: {
    isDecal: boolean;
    /** Only for whatever has a tone, see `InkMaterials.focus`. */
    focus?: { readonly value: Vector3 } | undefined;
  },
): Kind {
  const { focus } = options;
  const isToned = focus !== undefined;
  const isCel = material instanceof MeshToonMaterial;
  const writer = options.isDecal ? "DECAL" : isCel ? "CEL" : "FLAT";
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    if (focus) shader.uniforms["inkFocus"] = focus;
    shader.vertexShader = `
attribute vec4 inkNumbers;
flat varying vec4 inkNumbersIn;${isToned ? toneVertexDeclaration : ""}
${replaceIn(
  isToned
    ? replaceIn(
        shader.vertexShader,
        "#include <project_vertex>",
        `#include <project_vertex>${toneVertexCode}`,
      )
    : shader.vertexShader,
  "#include <begin_vertex>",
  "#include <begin_vertex>\ninkNumbersIn = inkNumbers;",
)}`;
    let fragmentShader = replaceIn(
      shader.fragmentShader,
      "#include <dithering_fragment>",
      `#include <dithering_fragment>\n${inkOutputs[writer]}`,
    );
    if (isCel) {
      fragmentShader = replaceIn(
        fragmentShader,
        "#include <lights_toon_pars_fragment>",
        litToonLighting,
      );
    }
    if (isToned) {
      const isAdded = material.blending === AdditiveBlending;
      fragmentShader = replaceIn(
        fragmentShader,
        "#include <opaque_fragment>",
        `${isAdded ? toneLightCode : toneSurfaceCode}\n#include <opaque_fragment>`,
      );
    }
    shader.fragmentShader = `
layout(location = 1) out highp vec4 inkNumbersOut;
layout(location = 2) out highp vec4 inkNormalOut;
flat varying vec4 inkNumbersIn;
float inkLight = 0.0;${isToned ? toneFragmentDeclaration : ""}
${fragmentShader}`;
  };
  // Materials with the same key share their shader.
  const isAdded = isToned && material.blending === AdditiveBlending;
  material.customProgramCacheKey = () =>
    `ink ${writer} ${isCel} ${isToned} ${isAdded}`;
  return material;
}

/** Turns baked batches into meshes and remembers what has to be freed later. */
export class InkMaterials {
  /**
   * Where the camera looks, as x and z on the map, and how much whatever is far
   * away from there steps back, from 0 to 1. Only for what has a `Tone`.
   */
  readonly focus = { value: new Vector3() };
  readonly #materials = new Map<string, Material>();
  /** Those whose points have a tone */
  readonly #toned = new Set<Material>();
  readonly #textures = new Map<Drawing, CanvasTexture>();
  readonly #meshes: Mesh[] = [];
  readonly #skeletons = new Set<Skeleton>();
  /** Shadow, shadow, half light, light: this makes the hard steps. */
  readonly #steps = new DataTexture(
    new Uint8Array(
      [0, 0, 120, 255].flatMap((level) => [level, level, level, 255]),
    ),
    4,
    1,
  );

  constructor() {
    this.#steps.minFilter = this.#steps.magFilter = NearestFilter;
    this.#steps.needsUpdate = true;
  }

  createGroup(batches: readonly Batch[]): Group {
    const group = new Group();
    for (const batch of batches) group.add(this.#createMesh(batch));
    return group;
  }

  /** Like `createGroup`, but the graphics card moves the points with joints. */
  createJointedGroup(batches: readonly Batch[], skeleton: Skeleton): Group {
    const group = new Group();
    for (const batch of batches) group.add(this.#createMesh(batch, skeleton));
    this.#skeletons.add(skeleton);
    return group;
  }

  textureOf(drawing: Drawing): CanvasTexture {
    const known = this.#textures.get(drawing);
    if (known) return known;
    const canvas = document.createElement("canvas");
    canvas.width = drawing.width;
    canvas.height = drawing.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser cannot draw on a canvas");
    drawing.draw(context);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    // The pads are seen from a low angle, without this their symbols blur.
    texture.anisotropy = 8;
    this.#textures.set(drawing, texture);
    return texture;
  }

  #createMesh(batch: Batch, skeleton?: Skeleton): Mesh {
    const material = this.materialFor(batch);
    const mesh = skeleton
      ? new SkinnedMesh(batch.geometry, material)
      : new Mesh(batch.geometry, material);
    // The geometry is already in the coordinates of the skeleton.
    if (skeleton) (mesh as SkinnedMesh).bind(skeleton, new Matrix4());
    mesh.castShadow = batch.castsShadow;
    mesh.receiveShadow = true;
    // Light cones and glass belong in front of everything painted on a surface.
    mesh.renderOrder = batch.paint.opacity < 1 ? 1 : batch.isDecal ? -5 : 0;
    // Light shines on everything painted on a surface.
    if (batch.paint.isLight) mesh.renderOrder = 2;
    this.#meshes.push(mesh);
    return mesh;
  }

  /** The same kind of paint always gets the same material. */
  materialFor({
    paint,
    isDecal,
    isJointed,
    isToned,
  }: Pick<Batch, "paint" | "isDecal" | "isJointed"> &
    Partial<Pick<Batch, "isToned">>): Material {
    const texture = paint.drawing ? this.textureOf(paint.drawing) : null;
    const key = [
      paint.finish,
      texture?.id,
      paint.opacity,
      paint.isPulledForward,
      paint.isLight,
      isDecal,
      // Three.js would prepare the shader again and again if both shared one.
      isJointed,
      isToned ?? false,
    ].join();
    const known = this.#materials.get(key);
    if (known) return known;
    const options = {
      map: texture,
      vertexColors: true,
      side: DoubleSide,
      // Otherwise three.js would draw each face twice, once from behind, where
      // the body hides it anyway.
      forceSinglePass: isJointed,
      transparent: isDecal,
      opacity: paint.opacity,
      depthWrite: paint.opacity === 1 && !paint.isLight,
      blending: paint.isLight ? AdditiveBlending : NormalBlending,
      polygonOffset: paint.isPulledForward,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    };
    const material =
      paint.finish === "CEL"
        ? new MeshToonMaterial({ ...options, gradientMap: this.#steps })
        : new MeshBasicMaterial(options);
    writeInk(material, { isDecal, focus: isToned ? this.focus : undefined });
    if (isToned) this.#toned.add(material);
    this.#materials.set(key, material);
    return material;
  }

  /**
   * The same surface in another color, such as for somebody who is covered in
   * soot. Everything painted on it gets darker or lighter by the same amount.
   * @param glow A color that comes on top, no matter how dark it is.
   */
  tint(
    material: Material,
    {
      color,
      strength = 1,
      glow,
    }: { color: string; strength?: number; glow?: string },
  ): Material {
    const key = `tint ${material.uuid} ${color} ${strength} ${glow}`;
    const known = this.#materials.get(key);
    if (known) return known;
    const tinted = material.clone();
    if ("color" in tinted && tinted.color instanceof Color) {
      tinted.color.set(color).multiplyScalar(strength);
    }
    if (glow && tinted instanceof MeshToonMaterial) tinted.emissive.set(glow);
    // Three.js does not copy what was added to the shader.
    writeInk(tinted, {
      isDecal: material.transparent,
      focus: this.#focusOf(material),
    });
    this.#materials.set(key, tinted);
    return tinted;
  }

  /**
   * For whatever must not get lost behind something else: it is only visible
   * where it is hidden, and lets what hides it shine through.
   */
  seeThrough(material: Material, opacity: number): Material {
    const key = `behind ${material.uuid} ${opacity}`;
    const known = this.#materials.get(key);
    if (known) return known;
    const hidden = material.clone();
    hidden.depthFunc = GreaterDepth;
    hidden.depthWrite = false;
    hidden.polygonOffset = false;
    hidden.transparent = true;
    hidden.opacity = opacity;
    // Three.js does not copy what was added to the shader.
    writeInk(hidden, { isDecal: true, focus: this.#focusOf(material) });
    this.#materials.set(key, hidden);
    return hidden;
  }

  #focusOf(material: Material) {
    return this.#toned.has(material) ? this.focus : undefined;
  }

  dispose(): void {
    for (const mesh of this.#meshes) mesh.geometry.dispose();
    for (const material of this.#materials.values()) material.dispose();
    for (const texture of this.#textures.values()) texture.dispose();
    for (const skeleton of this.#skeletons) skeleton.dispose();
    this.#steps.dispose();
  }
}
