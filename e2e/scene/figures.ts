/**
 * Shows the gang in motion, without the district around it. Open it with
 * `npx vite e2e/scene` at `/figures.html`. `render-figures.ts` takes its
 * pictures from here, too.
 */
import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import {
  type Action,
  actions,
} from "../../src/client/scene/figures/animation.ts";
import {
  createFigure,
  figureDesigns,
  type FigureName,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import type { Figure } from "../../src/client/scene/figures/figure.ts";
import { followPawn } from "../../src/client/scene/figures/follow-pawn.ts";
import { Gait } from "../../src/client/scene/figures/gait.ts";
import { hop } from "../../src/client/scene/figures/hop.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import {
  type FrameStatistics,
  InkRenderer,
} from "../../src/client/scene/ink/ink-renderer.ts";
import { cel } from "../../src/client/scene/ink/paint.ts";
import { addPart, addThing } from "../../src/client/scene/ink/parts.ts";
import { createBox } from "../../src/client/scene/shapes/geometries.ts";
import {
  createPawn,
  idle,
  type Input,
  movePawns,
  type Pawn,
  shoveSpeed,
  stepsPerSecond,
  walkSpeed,
} from "../../src/shared/movement.ts";

declare global {
  interface Window {
    gang: {
      /** One row per action, with moments from its beginning to its end. */
      drawSheet: (name: FigureName) => string;
      /** One row per figure with everything a face can tell. */
      drawFaces: (names: readonly FigureName[]) => string;
      /** Everybody next to each other, as in the approved picture. */
      drawLineup: () => string;
      /** One frame of everybody running past the camera. */
      drawRun: (seconds: number) => string;
      /** One frame of two pawns that run, jump and shove, as in a minigame. */
      drawFight: (seconds: number) => string;
      /** One frame of everybody hopping over pads. */
      drawHop: (seconds: number) => string;
      countWork: () => FrameStatistics & { withoutFigures: FrameStatistics };
    };
  }
}

const canvas = document.createElement("canvas");
document.body.append(canvas);
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");
const renderer = new InkRenderer(canvas, context);
const materials = new InkMaterials();
const camera = new PerspectiveCamera(22, 1, 0.5, 200);

const baker = new Baker();
const tileWidth = 1;
const ground = addThing(new PerspectiveCamera());
for (let tile = -30; tile < 30; tile++) {
  // Stripes on the ground show whether feet slide.
  const color = tile % 2 ? "#3d6462" : "#466f6c";
  addPart(ground, createBox(tileWidth, 0.2, 40, 0.01), cel(color), [
    (tile + 0.5) * tileWidth,
    -0.1,
    0,
  ]);
}
const floor = materials.createGroup(baker.bake(ground));
const background = addThing(new PerspectiveCamera());
addPart(background, createBox(80, 30, 0.2, 0.01), cel("#d9cb94"), [0, 14, -7]);
renderer.add(floor, materials.createGroup(baker.bake(background)));
const gang = Object.fromEntries(
  figureNames.map((name) => {
    const figure = createFigure(name, baker, materials);
    renderer.add(figure.object);
    return [name, figure];
  }),
) as Record<FigureName, Figure>;

function lookAt(target: Vector3, position: Vector3, extent: number): void {
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  renderer.frame({ center: target, extent, lineScale: 1 });
}

function resize(width: number, height: number, lineHeight: number): void {
  if (canvas.width === width && canvas.height === height) return;
  renderer.resize(width, height, lineHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function showOnly(names: readonly FigureName[]): void {
  for (const name of figureNames) {
    gang[name].object.visible = names.includes(name);
  }
}

/** Moves the ground back below a figure that stays where it is. */
function moveFloor(heading: number, distance: number): void {
  const offset = MathUtils.euclideanModulo(-distance, 2 * tileWidth);
  floor.rotation.y = heading - Math.PI / 2;
  floor.position.set(Math.sin(heading), 0, Math.cos(heading));
  floor.position.multiplyScalar(offset);
}

/** Many small pictures end up on one large canvas. */
function createSheet(width: number, height: number) {
  const sheet = document.createElement("canvas");
  sheet.width = width;
  sheet.height = height;
  const picture = sheet.getContext("2d");
  if (!picture) throw new Error("The browser cannot draw on a canvas");
  return { sheet, picture };
}

const cell = { width: 280, height: 300 };
const columns = 8;
/** Which moments of an action tell the most, in seconds */
function momentsOf(name: FigureName, action: Action): number[] {
  const { temperament, size } = figureDesigns[name];
  const { habits, cheer, sulk, surf, walk, run } = temperament;
  const { brawl, handling, sneak } = temperament;
  const { ride, drive } = temperament.riding;
  const { tug } = temperament.tugging;
  const spread = (from: number, to: number) =>
    Array.from(
      { length: columns },
      (_, column) => from + ((to - from) * column) / columns,
    );
  switch (action) {
    case "STAND": {
      // Most of the time nothing happens, so only the keys are interesting.
      const busy = habits.keys.filter(([, sketch]) => Object.keys(sketch)[0]);
      const step = busy.length / (columns - 1);
      return spread(0, columns).map((column) =>
        column === 0 ? 0 : (busy[Math.floor((column - 1) * step)]?.[0] ?? 0),
      );
    }
    case "WALK":
    case "RUN": {
      const haste = action === "RUN" ? 1 : 0;
      const speed = speedOf(name, action);
      const gait = new Gait(walk, run, size);
      return spread(1, 1 + 1 / gait.turnsPerSecond(speed, haste));
    }
    case "REACH":
    case "HAUL":
      return spread(0, 0.48);
    case "SAW":
      return spread(0, 1);
    case "SNEAK": {
      const gait = new Gait(sneak, sneak, size);
      return spread(1, 1 + 1 / gait.turnsPerSecond(sneak.speed, 1));
    }
    case "JUMP":
      return spread(-0.08, 0.72);
    case "STAGGER":
      return spread(0.03, 0.55);
    case "SHOVE":
      return spread(0.02, 0.5);
    case "FALL":
      return spread(0.1, 0.8);
    case "CHEER":
      return spread(0.25, 0.25 + (cheer.loopSeconds ?? 0));
    case "SULK":
      return spread(0.5, 0.5 + (sulk.loopSeconds ?? 0));
    case "SURF":
      return spread(0.3, 0.3 + (surf.loopSeconds ?? 0));
    case "GUARD":
      return spread(0.3, 0.3 + (brawl.guard.loopSeconds ?? 0));
    case "RIDE":
      return spread(0.3, 0.3 + (ride.loopSeconds ?? 0));
    case "DRIVE":
      return spread(0.3, 0.3 + (drive.loopSeconds ?? 0));
    case "ROW":
      return spread(0, 1);
    case "TUG":
      return spread(0.3, 0.3 + (tug.loopSeconds ?? 0));
    case "DUCK":
    case "BLOCK":
    case "FEINT":
      return spread(0.02, 0.5);
    case "PUSH":
      return spread(0.2, 1.2);
    case "STARE":
    case "WEEP":
    case "HEAVE":
    case "ACCUSE":
    case "HOIST":
    case "LISTEN":
      return spread(0.3, 1.7);
    case "SHOCK":
      return spread(0.05, 0.45);
    case "BRACE":
      return spread(0.3, 0.3 + (handling.brace.loopSeconds ?? 0));
    case "READY":
      return spread(0.3, 0.3 + (handling.ready.loopSeconds ?? 0));
    case "CARRY":
      return spread(0.3, 0.3 + (handling.carry.loopSeconds ?? 0));
    case "THROW":
      return spread(0, 0.6);
    case "BALANCE":
      return spread(0.2, 1.3);
    case "PADDLE":
      return spread(0.2, 0.9);
    case "ROLL":
      return spread(0.05, 1.15);
    case "DOUBLE_TAKE":
      return spread(0.1, 1.4);
    case "TRIUMPH":
      return spread(0.2, 4);
    case "PELTED":
      return spread(0.05, 1.8);
  }
}

function speedOf(name: FigureName, action: Action): number {
  const { walk, sneak } = figureDesigns[name].temperament;
  if (action === "RUN") return walkSpeed;
  if (action === "SNEAK") return sneak.speed;
  return action === "WALK" ? walk.speed : 0;
}

/** Starts from scratch, so that a picture only depends on its own moment. */
function showMoment(name: FigureName, action: Action, seconds: number): Figure {
  const figure = gang[name];
  figure.place(new Vector3(), action === "STAND" ? -0.2 : -0.8);
  figure.speed = 0;
  figure.perform("SULK");
  figure.advance(1, true);
  figure.perform("STAND");
  figure.advance(100, true);
  figure.speed = speedOf(name, action);
  let height = 0;
  if (action === "JUMP") {
    figure.perform("JUMP", -0.12);
    const air = Math.min(Math.max(0, seconds), figure.airSeconds);
    figure.advance(air + 0.12, false);
    height = 15 * air * (figure.airSeconds - air);
    if (seconds > figure.airSeconds) {
      figure.perform("STAND");
      figure.advance(seconds - figure.airSeconds, false);
      height = 0;
    }
    if (seconds < 0) {
      figure.perform("STAND");
      figure.advance(100, true);
      figure.perform("JUMP", -0.12);
      figure.advance(0.12 + seconds, false);
    }
  } else {
    figure.course = action === "STAGGER" ? Math.PI : 0;
    // Even whoever stands starts again, or the habits would go on somewhere.
    figure.perform(action, action === "STAND" ? 0 : undefined);
    figure.advance(seconds, false);
    if (action === "FALL") height = 0.5;
  }
  figure.position.y = height;
  return figure;
}

window.gang = {
  drawSheet(name) {
    showOnly([name]);
    const { sheet, picture } = createSheet(
      cell.width * columns,
      cell.height * actions.length,
    );
    resize(cell.width, cell.height, 900);
    const { body, size } = figureDesigns[name];
    const height = (body.profile.at(-1)?.[1] ?? 0) * size + 0.75;
    actions.forEach((action, row) => {
      // Whoever is in the air needs more room above.
      const isHigh = action === "JUMP" || action === "FALL";
      const center = height * (isHigh ? 0.62 : 0.46);
      const distance = height * (isHigh ? 4.3 : 3.35);
      momentsOf(name, action).forEach((seconds, column) => {
        const figure = showMoment(name, action, seconds);
        moveFloor(figure.heading, figure.speed * seconds);
        lookAt(
          new Vector3(0, center, 0),
          new Vector3(0, center + 1.6, distance),
          5,
        );
        renderer.render(camera);
        picture.drawImage(canvas, column * cell.width, row * cell.height);
      });
      picture.font = "bold 20px sans-serif";
      picture.fillText(action, 12, row * cell.height + 28);
    });
    return sheet.toDataURL();
  },

  drawFaces(names) {
    const size = 400;
    // A moment at which nothing is in front of the face
    const occasions: readonly [Action, seconds: number][] = [
      ["STAND", 0],
      ["SHOVE", 0.32],
      ["STAGGER", 0.3],
      ["CHEER", 0.1],
      ["SULK", 0],
    ];
    const { sheet, picture } = createSheet(
      size * occasions.length,
      size * names.length,
    );
    resize(size, size, 800);
    names.forEach((name, row) => {
      showOnly([name]);
      occasions.forEach(([action, seconds], column) => {
        const figure = showMoment(name, action, seconds);
        figure.place(new Vector3(), 0);
        figure.advance(action === "SULK" ? 3.5 : 0, false);
        moveFloor(0, 0);
        // The face moves with the chest, whose joint is in the waist.
        const { at } = figureDesigns[name].face;
        figure.object.updateMatrixWorld(true);
        const { waist } = figureDesigns[name];
        const face = new Vector3(0, at - (waist.from + waist.to) / 2, 0);
        figure.rig.jointOf("chest").localToWorld(face);
        lookAt(face, new Vector3(face.x, face.y + 0.35, face.z + 5), 5);
        renderer.render(camera);
        picture.drawImage(canvas, column * size, row * size);
      });
    });
    return sheet.toDataURL();
  },

  drawLineup() {
    showOnly(figureNames);
    resize(1920, 1080, 1080);
    moveFloor(0, 0);
    // Places and camera of `mockups/images/bande-zu-sechst.jpg`
    const places: Record<FigureName, readonly [x: number, heading: number]> = {
      KNARZ: [-5.1, 0.3],
      ZUNDER: [-3, 0.2],
      LOCKE: [-1.05, 0.14],
      BARON: [0.85, -0.05],
      KOLBEN: [2.8, -0.12],
      SPLITTER: [4.75, -0.3],
    };
    for (const name of figureNames) {
      const [x, heading] = places[name];
      gang[name].perform("STAND");
      gang[name].place(new Vector3(x, 0, 0), heading);
      gang[name].advance(100, true);
    }
    lookAt(new Vector3(-0.2, 1.55, 0), new Vector3(-0.2, 1.9, 17.9), 9);
    renderer.render(camera);
    return canvas.toDataURL();
  },

  drawRun(seconds) {
    showOnly(figureNames);
    resize(960, 540, 720);
    // Towards the light, or nobody would see their faces.
    const heading = -1.2;
    const [across, forward] = [Math.sin(heading), Math.cos(heading)];
    moveFloor(heading, 0);
    const lanes: Record<FigureName, readonly [ahead: number, lane: number]> = {
      SPLITTER: [5.2, -0.9],
      ZUNDER: [3.2, 0.7],
      LOCKE: [1.3, -0.6],
      KOLBEN: [-0.8, 0.9],
      BARON: [-2.9, -0.9],
      KNARZ: [-5, 0.6],
    };
    for (const name of figureNames) {
      const figure = gang[name];
      const [ahead, lane] = lanes[name];
      figure.place(new Vector3(), heading);
      figure.perform("STAND");
      figure.advance(100, true);
      figure.speed = walkSpeed;
      figure.perform("RUN");
      figure.advance(1 + seconds, false);
      const distance = ahead - 6.5 + seconds * walkSpeed;
      figure.position.set(
        across * distance - forward * lane,
        0,
        forward * distance - across * lane,
      );
    }
    lookAt(new Vector3(-0.3, 1.2, 0.5), new Vector3(-1.5, 2.8, 14.5), 9);
    renderer.render(camera);
    return canvas.toDataURL();
  },

  drawFight(seconds) {
    showOnly(["ZUNDER", "KNARZ"]);
    resize(960, 540, 720);
    moveFloor(Math.PI / 2, 0);
    const steps = Math.round(seconds * stepsPerSecond);
    let pawns: readonly Pawn[] = [createPawn(-4, 0), createPawn(1, 0.2)];
    for (const name of ["ZUNDER", "KNARZ"] as const) {
      gang[name].place(new Vector3(), Math.PI / 2);
      gang[name].perform("STAND");
      gang[name].advance(100, true);
    }
    const inputsAt = (step: number): Input[] => [
      {
        ...idle,
        x: step < 30 || step > 62 ? 1 : 0,
        jump: step > 4 && step < 8,
        shove: step === 30,
      },
      { ...idle, x: step < 4 ? -0.3 : 0 },
    ];
    for (let step = 0; step <= steps; step++) {
      pawns = movePawns(pawns, inputsAt(step), {
        halfWidth: 5,
        halfDepth: 4,
        edge: "DROP",
      });
      (["ZUNDER", "KNARZ"] as const).forEach((name, index) => {
        const pawn = pawns[index];
        if (pawn) followPawn(gang[name], pawn);
        gang[name].advance(1 / stepsPerSecond, false);
      });
    }
    lookAt(new Vector3(0.5, 1.3, 0), new Vector3(0.5, 4.5, 16), 9);
    renderer.render(camera);
    return canvas.toDataURL();
  },

  drawHop(seconds) {
    showOnly(figureNames);
    resize(960, 540, 720);
    moveFloor(0, 0);
    figureNames.forEach((name, lane) => {
      const figure = gang[name];
      const pads = [2.5, 0.85, -0.8, -2.45].map(
        (x) => new Vector3(x + (lane - 2.8) * 1.7, 0, (lane - 2.5) * 1.5),
      );
      figure.place(pads[0] ?? new Vector3(), 0);
      figure.perform("STAND");
      figure.advance(100, true);
      const frameSeconds = 1 / 60;
      let start = 0;
      let at = 0;
      for (let now = 0; now <= seconds; now += frameSeconds) {
        const [from, to] = [pads[at], pads[at + 1]];
        if (from && to && hop(figure, from, to, now - start)) {
          at++;
          start = now;
        }
        figure.advance(frameSeconds, false);
      }
    });
    lookAt(new Vector3(0, 1, 0), new Vector3(0, 9, 19), 9);
    renderer.render(camera);
    return canvas.toDataURL();
  },

  countWork() {
    window.gang.drawRun(0.9);
    const withFigures = renderer.render(camera);
    showOnly([]);
    const withoutFigures = renderer.render(camera);
    return { ...withFigures, withoutFigures };
  },
};

/** The part for people: everybody next to each other, as chosen in the form. */
function play(form: HTMLFormElement): void {
  const fieldOf = (name: string) =>
    form.elements.namedItem(name) as HTMLInputElement;
  fieldOf("action").innerHTML = actions
    .map((action) => `<option>${action}</option>`)
    .join("");
  let last = performance.now();
  let travelled = 0;
  function draw(now: number): void {
    requestAnimationFrame(draw);
    const pace = Number(fieldOf("pace").value);
    const seconds = Math.min((now - last) / 1000, 0.05) * pace;
    last = now;
    const speed = Number(fieldOf("speed").value);
    const action = fieldOf("action").value as Action;
    const isStepping = action === "WALK" || action === "RUN";
    figureNames.forEach((name, index) => {
      const figure = gang[name];
      figure.object.visible = true;
      figure.position.set((index - 2.5) * 2.3, 0, 0);
      figure.heading = Number(fieldOf("heading").value);
      figure.speed = isStepping || action === "SHOVE" ? speed : shoveSpeed / 2;
      figure.course = action === "STAGGER" ? Math.PI : 0;
      figure.perform(action);
      figure.advance(seconds, false);
    });
    if (isStepping) travelled += speed * seconds;
    moveFloor(Number(fieldOf("heading").value), travelled);
    resize(1280, 640, 900);
    lookAt(new Vector3(0, 1.4, 0), new Vector3(0, 3.8, 20), 9);
    renderer.render(camera);
  }
  requestAnimationFrame(draw);
}

const form = document.querySelector("form");
if (form && !navigator.webdriver) play(form);
