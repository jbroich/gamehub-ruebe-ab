import { bodyRadius, hasFallen, type Pawn } from "../../../shared/movement.ts";
import { shoveCoolDown } from "../../../shared/movement.ts";
import type { Contender } from "../contender.ts";
import { colorOf } from "../../characters.ts";
import type { Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { findTeamLook, needsTeamRings, type TeamLook } from "../team-looks.ts";

/** Everything a flat picture shows. */
export interface FlatMoment extends Moment {
  /** Whose pawns they are, in the same order. */
  readonly contenders: readonly Contender[];
  /** The position of the own pawn, or -1. */
  readonly own: number;
  /** Who plays together, if that is no secret. */
  readonly teams?: readonly Team[] | undefined;
}

/**
 * A minigame seen from above, for whoever has no graphics card. Simple shapes
 * that every computer can draw 60 times per second.
 */
export interface FlatPicture {
  readonly width: number;
  readonly height: number;
  draw(paper: CanvasRenderingContext2D, moment: FlatMoment): void;
}

/** Where something in the game appears on the paper. */
export interface Projection {
  readonly pixelsPerMeter: number;
  toX(x: number): number;
  toY(z: number, height?: number): number;
}

/** Who was drawn where, so that something can appear above them. */
interface DrawnPicture {
  projection: Projection;
  /** The middle of everybody, by the position of their pawn. */
  readonly figures: Map<number, { readonly x: number; readonly y: number }>;
}

const drawnPictures = new WeakMap<CanvasRenderingContext2D, DrawnPicture>();

/** Nothing for games whose picture shows no figures. */
export function findDrawnPicture(
  paper: CanvasRenderingContext2D,
): DrawnPicture | undefined {
  return drawnPictures.get(paper);
}

function rememberFigure(
  paper: CanvasRenderingContext2D,
  projection: Projection,
  position: number,
  place: { readonly x: number; readonly y: number },
): void {
  const known = drawnPictures.get(paper);
  const picture = known ?? { projection, figures: new Map() };
  picture.projection = projection;
  picture.figures.set(position, place);
  if (!known) drawnPictures.set(paper, picture);
}

export const flatInk = "#120d18";
export const flatBone = "#efe4c8";
export const flatAcid = "#f4d01c";
/** How far the ring of a team reaches beyond the body, in pixels. */
const teamRing = 11;
const teamDashes = 9;
/** For so many steps, the arm of whoever shoves is visible. */
const visibleShove = 6;
const chips = 14;

export function drawFlatPawn(
  paper: CanvasRenderingContext2D,
  projection: Projection,
  { pawns, contenders, own, teams = [] }: FlatMoment,
  position: number,
  /** How high the ground below the pawn is. */
  ground: number,
): void {
  const pawn = pawns[position];
  const contender = contenders[position];
  if (!pawn || !contender) return;
  const { character, name } = contender;
  const color = colorOf(character);
  if (hasFallen(pawn)) return drawChips(paper, projection, pawn, color);
  const x = projection.toX(pawn.x);
  const y = projection.toY(pawn.z, pawn.y);
  rememberFigure(paper, projection, position, { x, y });
  // Whoever ducks makes themselves small.
  const size = pawn.isDucking ? 0.7 : 1;
  const radius = size * bodyRadius * projection.pixelsPerMeter;
  // The shadow shows where a jump ends.
  drawCircle(paper, x, projection.toY(pawn.z, ground), radius, "#0007");
  if (pawn.shoveCoolDownSteps > shoveCoolDown - visibleShove) {
    const reach = 1.3 * radius;
    const handX = x + pawn.facingX * reach;
    const handY = y + pawn.facingZ * reach;
    drawCircle(paper, handX, handY, radius / 2, flatBone);
  }
  const team = teams.findIndex(({ positions }) => positions.includes(position));
  const look = needsTeamRings(teams) ? findTeamLook(team) : undefined;
  const isOwn = position === own;
  if (isOwn) {
    // Twice around, so that nobody has to look for it.
    const outside = radius + (look ? teamRing + 3 : 0);
    drawCircle(paper, x, y, outside + 13, flatInk);
    drawCircle(paper, x, y, outside + 10, look ? color : flatBone);
  }
  if (look) drawTeamRing(paper, x, y, radius, look, team);
  drawCircle(paper, x, y, radius, color);
  paper.lineWidth = 5;
  paper.strokeStyle = pawn.staggerSteps > 0 ? flatAcid : flatInk;
  paper.stroke();
  const faceX = x + (pawn.facingX * radius) / 2;
  const faceY = y + (pawn.facingZ * radius) / 2;
  drawCircle(paper, faceX, faceY, radius / 3, flatInk);
  const label = isOwn ? `${name} (du)` : name;
  const textColor = isOwn ? flatAcid : flatBone;
  writeFlat(paper, label, {
    x,
    y: y - radius - (isOwn ? 20 : 8) - (look ? teamRing : 0),
    size: isOwn ? 30 : 20,
    color: textColor,
  });
}

/** Plain for the first team, dashed for the second one, like in the scene. */
function drawTeamRing(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  { main, stripe }: TeamLook,
  team: number,
): void {
  drawCircle(paper, x, y, radius + teamRing + 3, flatInk);
  drawCircle(paper, x, y, radius + teamRing, main);
  const middle = radius + teamRing / 2;
  const dash = (Math.PI * middle) / teamDashes;
  paper.save();
  if (team > 0) paper.setLineDash([dash, dash]);
  paper.beginPath();
  paper.arc(x, y, team > 0 ? middle : radius + teamRing - 2, 0, 2 * Math.PI);
  paper.lineWidth = team > 0 ? teamRing : 4;
  paper.strokeStyle = stripe;
  paper.stroke();
  paper.restore();
}

/** What is left. The deeper the pawn has fallen, the further it flies. */
function drawChips(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  pawn: Pawn,
  color: string,
): void {
  const age = Math.min(1, -pawn.y / 20);
  if (age === 1) return;
  paper.fillStyle = color;
  for (let chip = 0; chip < chips; chip++) {
    const angle = (2 * Math.PI * chip) / chips;
    const reach = Math.sqrt(age) * (1 + (chip % 3)) * pixelsPerMeter;
    paper.save();
    paper.translate(
      toX(pawn.x) + Math.cos(angle) * reach,
      toY(pawn.z) + Math.sin(angle) * reach,
    );
    paper.rotate(angle + age * 8);
    paper.fillRect(-9, -5, 18, 10);
    paper.restore();
  }
}

export function writeFlat(
  paper: CanvasRenderingContext2D,
  text: string,
  { x, y, size, color }: { x: number; y: number; size: number; color: string },
): void {
  paper.font = `900 ${size}px "Londrina Solid", sans-serif`;
  paper.textAlign = "center";
  paper.lineJoin = "round";
  paper.lineWidth = size / 5;
  paper.strokeStyle = flatInk;
  paper.strokeText(text, x, y);
  paper.fillStyle = color;
  paper.fillText(text, x, y);
}

export function drawLine(
  paper: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): void {
  paper.beginPath();
  paper.moveTo(fromX, fromY);
  paper.lineTo(toX, toY);
  paper.stroke();
}

function drawCircle(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  paper.beginPath();
  paper.arc(x, y, radius, 0, 2 * Math.PI);
  paper.fillStyle = color;
  paper.fill();
}
