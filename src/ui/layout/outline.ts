import type { Point } from "../../language/types";
import type { BlockLayout } from "./types";

/**
 * The shape drawn around a block, with rounded corners so that a block that
 * holds others reads as one piece.
 */

/**
 * Round the corners of a closed polygon. Each corner is cut back by `radius`
 * (less, if its edges are short) and joined with a short curve, so the shape
 * keeps one smooth outline, concave corners included.
 *
 * @param points The corners, in order (the last joins back to the first).
 * @param radius How far each corner is cut back along its two edges.
 * @param steps How many straight pieces make each curve.
 */
export function roundedPolygon(points: Point[], radius: number, steps = 5): Point[] {
  const out: Point[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[(i + n - 1) % n];
    const here = points[i];
    const next = points[(i + 1) % n];
    const lenIn = Math.hypot(here.x - prev.x, here.y - prev.y);
    const lenOut = Math.hypot(next.x - here.x, next.y - here.y);
    const d = Math.min(radius, lenIn / 2, lenOut / 2);
    if (d <= 1e-9) {
      out.push(here);
      continue;
    }
    const a = { x: here.x + ((prev.x - here.x) / lenIn) * d, y: here.y + ((prev.y - here.y) / lenIn) * d };
    const b = { x: here.x + ((next.x - here.x) / lenOut) * d, y: here.y + ((next.y - here.y) / lenOut) * d };
    // a quadratic curve from a to b, bending towards the corner
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      out.push({ x: u * u * a.x + 2 * u * t * here.x + t * t * b.x, y: u * u * a.y + 2 * u * t * here.y + t * t * b.y });
    }
  }
  return out;
}

/**
 * The outline of a block that holds others, as one polygon: the header, the bar
 * down the left side, the strip that labels each slot, and the bar underneath,
 * with the gaps between them (where the inside blocks sit) cut out. Undefined
 * for a block with no inside. Drawing this as one shape, not several boxes, is
 * what makes a C-shaped block read as one piece.
 *
 * @param layout Where the parts of the block are.
 * @param radius How much to round the corners.
 */
export function blockOutline(layout: BlockLayout, radius = 0.1): Point[] | undefined {
  const { slots, footer, rows } = layout;
  if (!slots.length || !footer || !rows.length) return undefined;
  const left = rows[0].x;
  const top = rows[0].y;
  const headerBottom = rows[rows.length - 1].y + rows[rows.length - 1].h;
  const right = footer.x + footer.w;
  const bottom = footer.y + footer.h;
  // the right edge, going down: the header, then for each slot its strip (as
  // wide as the block) and the gap beside its blocks, then the bar underneath
  const edge = [{ x: left + rows[0].w, from: top, to: headerBottom }];
  for (const s of slots) {
    if (s.header) edge.push({ x: right, from: s.header.y, to: s.header.y + s.header.h });
    edge.push({ x: s.spine.x + s.spine.w, from: s.spine.y, to: s.spine.y + s.spine.h });
  }
  edge.push({ x: right, from: footer.y, to: bottom });
  const corners: Point[] = [{ x: left, y: top }];
  for (const e of edge) corners.push({ x: e.x, y: e.from }, { x: e.x, y: e.to });
  corners.push({ x: left, y: bottom });
  return roundedPolygon(corners, radius);
}
