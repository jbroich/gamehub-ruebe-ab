import { useContext, useEffect, useRef } from "react";
import { bodyRadius, shoveCoolDown, type Pawn } from "../shared/movement.ts";
import { moveOnPlayground, playground } from "../shared/playground.ts";
import { ConnectionContext } from "./connectionContext.ts";
import { Keys, listenToKeys } from "./keyboard.ts";
import { RoomMirror } from "./mirror.ts";

const pixelsPerMeter = 64;
const width = 2 * playground.halfWidth * pixelsPerMeter;
/** Room for whoever jumps at the upper edge. */
const top = 1.5 * pixelsPerMeter;
const height = top + 2 * playground.halfDepth * pixelsPerMeter;
/** By the number of the figure. */
const colors = ["#c98a3a", "#e5341c", "#8d5ab5", "#7da33c"];
const ink = "#120d18";
const bone = "#efe4c8";
/** For so many steps, the arm of whoever shoves is visible. */
const visibleShove = 6;

interface Label {
  name: string;
  color: string;
}

/**
 * Everybody runs around on an empty plane. TEMPORARY, belongs to the stand-in
 * for the minigames, see `ContestScreen`.
 */
export function Playground({
  names,
  figures,
  own,
}: {
  /** In the order of the pawns, like the figures. */
  names: readonly string[];
  figures: readonly number[];
  /** The position of the own pawn. */
  own: number;
}) {
  const connection = useContext(ConnectionContext);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<Label[]>([]);
  useEffect(() => {
    labels.current = names.map((name, position) => ({
      name: position === own ? `${name} (du)` : name,
      color: colors[figures[position] ?? 0] ?? bone,
    }));
  }, [names, figures, own]);

  useEffect(() => {
    const paper = canvas.current?.getContext("2d");
    if (!connection || !paper) return;
    const mirror = new RoomMirror({
      own,
      move: moveOnPlayground,
      send: (message) => connection.send(message),
    });
    const keys = new Keys();
    const stopListening = listenToKeys(keys, window);
    const stopSnapshots = connection.onSnapshot((snapshot) =>
      mirror.receive(snapshot, performance.now()),
    );
    let frame = requestAnimationFrame(function drawFrame() {
      mirror.advance(performance.now(), () => keys.read());
      draw(paper, mirror.show(), labels.current);
      frame = requestAnimationFrame(drawFrame);
    });
    return () => {
      cancelAnimationFrame(frame);
      stopSnapshots();
      stopListening();
    };
  }, [connection, own]);

  return (
    <>
      <canvas
        ref={canvas}
        width={width}
        height={height}
        role="img"
        aria-label="Spielfläche"
        style={{ width: "100%", background: "#2a2136" }}
      />
      <p>
        Laufen mit WASD oder den Pfeiltasten, springen mit der Leertaste,
        schubsen mit Umschalt oder J.
      </p>
    </>
  );
}

function draw(
  paper: CanvasRenderingContext2D,
  pawns: Pawn[],
  labels: Label[],
): void {
  paper.clearRect(0, 0, width, height);
  paper.fillStyle = "#4a3f55";
  paper.fillRect(0, top, width, height - top);
  const nearestLast = pawns
    .map((pawn, index) => ({ pawn, index }))
    .sort((a, b) => a.pawn.z - b.pawn.z);
  for (const { pawn, index } of nearestLast) {
    const x = (pawn.x + playground.halfWidth) * pixelsPerMeter;
    const ground = top + (pawn.z + playground.halfDepth) * pixelsPerMeter;
    const y = ground - pawn.y * pixelsPerMeter;
    const radius = bodyRadius * pixelsPerMeter;
    drawCircle(paper, x, ground, radius, "#0006");
    const faceX = x + (pawn.facingX * radius) / 2;
    const faceY = y + (pawn.facingZ * radius) / 2;
    if (pawn.shoveCoolDownSteps > shoveCoolDown - visibleShove) {
      const reach = 1.3 * radius;
      drawCircle(
        paper,
        x + pawn.facingX * reach,
        y + pawn.facingZ * reach,
        radius / 2,
        bone,
      );
    }
    drawCircle(paper, x, y, radius, labels[index]?.color ?? bone);
    paper.lineWidth = 5;
    paper.strokeStyle = pawn.staggerSteps > 0 ? "#f4d01c" : ink;
    paper.stroke();
    drawCircle(paper, faceX, faceY, radius / 3, ink);
    paper.fillStyle = bone;
    paper.font = "bold 24px sans-serif";
    paper.textAlign = "center";
    paper.fillText(labels[index]?.name ?? "", x, y - radius - 10);
  }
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
