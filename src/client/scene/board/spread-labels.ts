/** A label in the picture, in pixels. Its place is the middle of its top. */
export interface LabelBox {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Where it may move to, if there is another one: up or down. */
  direction: -1 | 1;
  isVisible: boolean;
}

const gap = 3;

function overlap(one: LabelBox, other: LabelBox): boolean {
  return (
    Math.abs(one.x - other.x) < (one.width + other.width) / 2 + gap &&
    one.y < other.y + other.height + gap &&
    other.y < one.y + one.height + gap
  );
}

/**
 * Moves labels that would hide each other. The first ones in the list stay where
 * they are, so an order that never changes keeps all of them calm.
 */
export function spreadLabels(labels: readonly LabelBox[]): void {
  for (const [index, label] of labels.entries()) {
    if (!label.isVisible) continue;
    // Behind every other label there is room for sure.
    for (let attempt = 0; attempt < index; attempt++) {
      const obstacle = findObstacle(labels, index, label);
      if (!obstacle) break;
      label.y =
        label.direction < 0
          ? obstacle.y - label.height - gap
          : obstacle.y + obstacle.height + gap;
    }
  }
}

function findObstacle(
  labels: readonly LabelBox[],
  count: number,
  label: LabelBox,
): LabelBox | undefined {
  for (let index = 0; index < count; index++) {
    const other = labels[index];
    if (other?.isVisible && overlap(other, label)) return other;
  }
  return undefined;
}
