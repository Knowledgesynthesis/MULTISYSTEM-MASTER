import type { PointerEvent as RPointerEvent } from 'react';

/** Converts a pointer event to SVG viewBox coordinates. */
export function svgPoint(e: RPointerEvent<SVGSVGElement> | RPointerEvent<SVGElement>, svg: SVGSVGElement | null): { x: number; y: number } | null {
  if (!svg) return null;
  const m = svg.getScreenCTM();
  if (!m) return null;
  const p = svg.createSVGPoint();
  p.x = e.clientX;
  p.y = e.clientY;
  const q = p.matrixTransform(m.inverse());
  return { x: q.x, y: q.y };
}

/** Builds an SVG path from points, rounding to 2 decimals to keep the DOM light. */
export function pathFrom(pts: [number, number][]): string {
  let d = '';
  for (let i = 0; i < pts.length; i++) d += (i ? 'L' : 'M') + pts[i][0].toFixed(2) + ' ' + pts[i][1].toFixed(2);
  return d;
}

export const fmt = (v: number, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');
