type Point = {
  left: number;
  top: number;
};

type Rectangle = Point & {
  right: number;
  bottom: number;
};

/** The closest clear position lies on the preferred axis or beside an obstacle. */
export function placeCompass(preferred: Point, limits: Rectangle, size: number, obstacles: Rectangle[]) {
  const gap = 8;
  const maxLeft = limits.right - size;
  const maxTop = limits.bottom - size;
  if (maxLeft < limits.left || maxTop < limits.top) return null;

  const x = Math.max(limits.left, Math.min(maxLeft, preferred.left));
  const y = Math.max(limits.top, Math.min(maxTop, preferred.top));
  const clear = (left: number, top: number) => obstacles.every(rect =>
    left + size + gap <= rect.left || left >= rect.right + gap
    || top + size + gap <= rect.top || top >= rect.bottom + gap);
  if (clear(x, y)) return {
    left: x,
    top: y,
  };

  const columns = new Set([x]);
  const rows = new Set([y]);
  for (const rect of obstacles) {
    columns.add(rect.left - size - gap).add(rect.right + gap);
    rows.add(rect.top - size - gap).add(rect.bottom + gap);
  }
  let best: Point | null = null;
  let distance = Infinity;
  for (const left of columns) {
    if (left < limits.left || left > maxLeft) continue;
    for (const top of rows) {
      if (top < limits.top || top > maxTop) continue;
      const delta = (left - x) ** 2 + (top - y) ** 2;
      if (delta < distance && clear(left, top)) {
        best = {
          left,
          top,
        };
        distance = delta;
      }
    }
  }
  return best;
}
