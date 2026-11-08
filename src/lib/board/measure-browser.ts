import { FONT_FAMILY } from "./styles";
import { approximateMeasure, type Measure } from "./text-layout";

export type ResettableMeasure = Measure & { reset(): void };

/** Measures text with a canvas so wrapping matches what the SVG renderer draws. */
export function createCanvasMeasure(): ResettableMeasure {
  const ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  const cache = new Map<string, number>();
  const measure = ((text: string, fontSize: number) => {
    if (!ctx) return approximateMeasure(text, fontSize);
    const key = `${fontSize}|${text}`;
    let width = cache.get(key);
    if (width === undefined) {
      ctx.font = `${fontSize}px ${FONT_FAMILY}`;
      width = ctx.measureText(text).width;
      if (cache.size > 5000) cache.clear();
      cache.set(key, width);
    }
    return width;
  }) as ResettableMeasure;
  measure.reset = () => cache.clear();
  return measure;
}
