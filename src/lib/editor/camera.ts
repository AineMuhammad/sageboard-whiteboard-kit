import type { Box, Point } from "../board/geometry";

/** screen = (world + {x, y}) * z */
export interface Camera {
  x: number;
  y: number;
  z: number;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

export function screenToWorld(p: Point, cam: Camera): Point {
  return { x: p.x / cam.z - cam.x, y: p.y / cam.z - cam.y };
}

export function worldToScreen(p: Point, cam: Camera): Point {
  return { x: (p.x + cam.x) * cam.z, y: (p.y + cam.y) * cam.z };
}

/** Zooms so that the world point under `screenPoint` stays under it. */
export function zoomAt(cam: Camera, screenPoint: Point, nextZoom: number): Camera {
  const z = clampZoom(nextZoom);
  const world = screenToWorld(screenPoint, cam);
  return { x: screenPoint.x / z - world.x, y: screenPoint.y / z - world.y, z };
}

export function panBy(cam: Camera, dxScreen: number, dyScreen: number): Camera {
  return { ...cam, x: cam.x + dxScreen / cam.z, y: cam.y + dyScreen / cam.z };
}

export function nextZoomStep(z: number, direction: 1 | -1): number {
  if (direction === 1) return ZOOM_STEPS.find((s) => s > z + 1e-6) ?? MAX_ZOOM;
  return [...ZOOM_STEPS].reverse().find((s) => s < z - 1e-6) ?? MIN_ZOOM;
}

/** Camera that fits `content` inside a viewport, never zooming past 100%. */
export function fitCamera(content: Box, viewport: { w: number; h: number }, padding = 64): Camera {
  const availableW = Math.max(1, viewport.w - padding * 2);
  const availableH = Math.max(1, viewport.h - padding * 2);
  const z = clampZoom(Math.min(1, availableW / Math.max(1, content.w), availableH / Math.max(1, content.h)));
  return {
    x: viewport.w / 2 / z - (content.x + content.w / 2),
    y: viewport.h / 2 / z - (content.y + content.h / 2),
    z,
  };
}
