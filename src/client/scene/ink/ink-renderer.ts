import {
  AmbientLight,
  Camera,
  Color,
  DirectionalLight,
  HalfFloatType,
  type IUniform,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  type Object3D,
  PCFShadowMap,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { outstandingThing } from "./baker.ts";
import {
  edgeShader,
  inkShader,
  rowDistanceShader,
  screenVertexShader,
} from "./line-shaders.ts";
import { palette } from "./palette.ts";

/** The look was drawn for a picture of this height, see `inkShader`. */
const drawnHeight = 1440;
const outerWidth = 3.9;
const innerWidth = 1.5;
/** Of the light around whatever has to stand out */
const rimWidth = 4.6;
/** Compared with the numbers in the picture, none of them is the same. */
const noThing = -1;

/** Light around a thing, as if it was cut out of paper */
export interface Rim {
  /** See `Baker.latestNumber`. Without one, nothing gets it. */
  readonly number: number | undefined;
  readonly color: string;
  /** In pixels of the drawing, like all other lines */
  readonly width: number;
}

const shadowPixels = 4096;
const sunDirection = new Vector3(-9, 12, 9);

/** Where light and shadow are needed, and how thick the lines are there. */
export interface Framing {
  readonly center: Vector3;
  /** How far light and shadow reach from the center. */
  readonly extent: number;
  /** From far away, thinner lines keep small things readable. */
  readonly lineScale: number;
}

export interface FrameStatistics {
  readonly drawCalls: number;
  readonly triangles: number;
}

/** A step that paints the whole picture with one shader. */
class ScreenPass {
  readonly #scene = new Scene();
  readonly #camera = new Camera();
  readonly #mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(fragmentShader: string, uniforms: Record<string, IUniform>) {
    this.#mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms,
        vertexShader: screenVertexShader,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.#mesh.frustumCulled = false;
    this.#scene.add(this.#mesh);
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(this.#scene, this.#camera);
  }

  dispose(): void {
    this.#mesh.geometry.dispose();
    this.#mesh.material.dispose();
  }
}

/**
 * Renders a scene that looks like drawn with ink. The scene itself is only
 * drawn once: each pixel gets its color, the numbers of its thing and part, its
 * light and its normal at the same time. The lines come from the differences.
 */
export class InkRenderer {
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #sun = new DirectionalLight("#fff1c9", 3.1);

  /** Color, then numbers with the light in alpha, then normals. */
  readonly #picture = new WebGLRenderTarget(4, 4, {
    count: 3,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  });
  readonly #edges = createDataTarget();
  readonly #rowDistances = createDataTarget();

  readonly #resolution = { value: new Vector2() };
  readonly #scale = { value: 1 };
  readonly #outerWidth = { value: outerWidth };
  readonly #innerWidth = { value: innerWidth };
  readonly #rimWidth = { value: rimWidth };
  readonly #rim = { value: new Color(palette.bone) };
  readonly #outstanding = { value: outstandingThing / 255 };
  readonly #second = { value: noThing };
  readonly #secondRim = { value: new Color(palette.bone) };
  readonly #secondRimWidth = { value: rimWidth };
  /** Nothing is quiet as long as this is below every number. */
  readonly #mostQuiet = { value: -1 };
  readonly #quietWidth = { value: 1 };
  readonly #quietStrength = { value: 1 };
  readonly #passes: {
    edges: ScreenPass;
    rowDistances: ScreenPass;
    ink: ScreenPass;
  };

  readonly #toSun: Matrix4;
  readonly #fromSun: Matrix4;
  #extent = 0;

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.#renderer = new WebGLRenderer({
      canvas,
      context,
      antialias: false,
      depth: false,
    });
    this.#renderer.setPixelRatio(1);
    this.#renderer.setClearColor(new Color(0, 0, 0), 1);
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    // Four renderings make one picture, their numbers are added up.
    this.#renderer.info.autoReset = false;

    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.set(shadowPixels, shadowPixels);
    this.#sun.shadow.normalBias = 0.025;
    this.#sun.shadow.bias = -0.0004;
    const surroundings = new AmbientLight("#4a7a9a", 1.45);
    this.#scene.add(surroundings, this.#sun, this.#sun.target);
    this.#fromSun = new Matrix4().lookAt(
      sunDirection,
      new Vector3(),
      new Vector3(0, 1, 0),
    );
    this.#toSun = this.#fromSun.clone().invert();

    const [colors, numbers, normals] = this.#picture.textures as [
      Texture,
      Texture,
      Texture,
    ];
    // Light colors need more than one byte, and the wobble looks between pixels.
    colors.type = HalfFloatType;
    colors.minFilter = colors.magFilter = LinearFilter;
    this.#passes = {
      edges: new ScreenPass(edgeShader, {
        numbers: { value: numbers },
        normals: { value: normals },
        resolution: this.#resolution,
        outstanding: this.#outstanding,
        second: this.#second,
        mostQuiet: this.#mostQuiet,
      }),
      rowDistances: new ScreenPass(rowDistanceShader, {
        edges: { value: this.#edges.texture },
        resolution: this.#resolution,
      }),
      ink: new ScreenPass(inkShader, {
        colors: { value: colors },
        numbers: { value: numbers },
        normals: { value: normals },
        rowDistances: { value: this.#rowDistances.texture },
        resolution: this.#resolution,
        scale: this.#scale,
        outerWidth: this.#outerWidth,
        innerWidth: this.#innerWidth,
        ink: { value: new Color(palette.ink) },
        rim: this.#rim,
        rimWidth: this.#rimWidth,
        secondRim: this.#secondRim,
        secondRimWidth: this.#secondRimWidth,
        mostQuiet: this.#mostQuiet,
        quietWidth: this.#quietWidth,
        quietStrength: this.#quietStrength,
      }),
    };
  }

  add(...objects: Object3D[]): void {
    this.#scene.add(...objects);
  }

  remove(...objects: Object3D[]): void {
    this.#scene.remove(...objects);
  }

  /**
   * Draws the outlines of quiet things thinner and paler than all others.
   * @param quietThings Everything up to this number is quiet, see `Baker`.
   * @param look Compared to all other outlines, from 0 to 1
   */
  softenLines(
    quietThings: number,
    { width, strength }: { width: number; strength: number },
  ): void {
    this.#mostQuiet.value = (quietThings + 0.5) / 255;
    this.#quietWidth.value = width;
    this.#quietStrength.value = strength;
  }

  /**
   * Gives up to two things a light rim, instead of the one that was baked to
   * have it. Where both would be, the first one wins.
   */
  putRims([first, second]: readonly [Rim, Rim]): void {
    const valueOf = ({ number }: Rim) =>
      number === undefined ? noThing : number / 255;
    this.#outstanding.value = valueOf(first);
    this.#rim.value.set(first.color);
    this.#rimWidth.value = first.width;
    this.#second.value = valueOf(second);
    this.#secondRim.value.set(second.color);
    this.#secondRimWidth.value = second.width;
  }

  /**
   * Sets how many pixels are rendered.
   * @param lineHeight The height that decides how thick the lines are. It
   * differs from the height of the picture if that shows more than usual.
   */
  resize(width: number, height: number, lineHeight: number): void {
    this.#renderer.setSize(width, height, false);
    for (const target of [this.#picture, this.#edges, this.#rowDistances]) {
      target.setSize(width, height);
    }
    this.#resolution.value.set(width, height);
    this.#scale.value = lineHeight / drawnHeight;
  }

  /** Moves light and shadow to where the camera looks. */
  frame({ center, extent, lineScale }: Framing): void {
    const { shadow, target, position } = this.#sun;
    // Small changes keep the old extent, otherwise all shadows would tremble
    // while the camera moves away.
    if (Math.abs(extent - this.#extent) > 0.4) {
      this.#extent = extent;
      Object.assign(shadow.camera, {
        left: -extent,
        right: extent,
        top: extent,
        bottom: -extent,
        near: 0.1,
        far: 60 + extent * 3,
      });
      shadow.camera.updateProjectionMatrix();
    }
    // For the same reason, the light only moves by whole pixels of the shadow.
    const step = (this.#extent * 2) / shadowPixels;
    const place = center.clone().applyMatrix4(this.#toSun);
    place.x = Math.round(place.x / step) * step;
    place.y = Math.round(place.y / step) * step;
    place.applyMatrix4(this.#fromSun);
    target.position.copy(place);
    position.copy(place).addScaledVector(sunDirection, 1 + extent / 24);
    this.#outerWidth.value = outerWidth * lineScale;
    this.#innerWidth.value = innerWidth * lineScale;
  }

  /**
   * Prepares the shaders in the background. Browsers that cannot do that
   * prepare them with the first frame.
   */
  async compile(camera: PerspectiveCamera): Promise<void> {
    if (!this.#renderer.extensions.has("KHR_parallel_shader_compile")) return;
    this.#renderer.setRenderTarget(this.#picture);
    await this.#renderer.compileAsync(this.#scene, camera);
  }

  render(camera: PerspectiveCamera): FrameStatistics {
    const { info } = this.#renderer;
    info.reset();
    this.#renderer.setRenderTarget(this.#picture);
    this.#renderer.render(this.#scene, camera);
    this.#passes.edges.render(this.#renderer, this.#edges);
    this.#passes.rowDistances.render(this.#renderer, this.#rowDistances);
    this.#passes.ink.render(this.#renderer, null);
    return { drawCalls: info.render.calls, triangles: info.render.triangles };
  }

  /** Frees everything. The canvas cannot be used again afterwards. */
  dispose(): void {
    for (const pass of Object.values(this.#passes)) pass.dispose();
    for (const target of [this.#picture, this.#edges, this.#rowDistances]) {
      target.dispose();
    }
    this.#sun.dispose();
    this.#renderer.dispose();
    // Browsers only allow a few contexts and collect lost ones late.
    this.#renderer.forceContextLoss();
  }
}

/** Holds numbers, so nothing may be mixed between pixels. */
function createDataTarget(): WebGLRenderTarget {
  return new WebGLRenderTarget(4, 4, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
  });
}
