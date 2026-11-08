import { LINE_HEIGHT } from "./styles";

/** Returns the rendered width of `text` at `fontSize` in canvas units. */
export type Measure = (text: string, fontSize: number) => number;

/** Deterministic fallback used in tests and on the server: ~0.55em per character. */
export const approximateMeasure: Measure = (text, fontSize) => text.length * fontSize * 0.55;

export function wrapText(text: string, maxWidth: number, fontSize: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph === "") {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of paragraph.split(/(\s+)/)) {
      if (word === "") continue;
      const candidate = line + word;
      if (measure(candidate, fontSize) <= maxWidth || line === "") {
        line = candidate;
      } else {
        lines.push(line.trimEnd());
        line = word.trimStart();
      }
      // Break words that are longer than a full line on their own.
      while (measure(line, fontSize) > maxWidth && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && measure(line.slice(0, cut), fontSize) > maxWidth) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

export function textBlockHeight(lineCount: number, fontSize: number): number {
  return Math.max(1, lineCount) * fontSize * LINE_HEIGHT;
}

const STICKY_FONT_SIZES = [28, 24, 20, 17, 15, 13, 11];

/** Picks the largest font size at which the text fits inside the given area. */
export function fitText(
  text: string,
  width: number,
  height: number,
  measure: Measure,
): { fontSize: number; lines: string[] } {
  for (const fontSize of STICKY_FONT_SIZES) {
    const lines = wrapText(text, width, fontSize, measure);
    if (textBlockHeight(lines.length, fontSize) <= height) return { fontSize, lines };
  }
  const fontSize = STICKY_FONT_SIZES[STICKY_FONT_SIZES.length - 1];
  const maxLines = Math.max(1, Math.floor(height / (fontSize * LINE_HEIGHT)));
  return { fontSize, lines: wrapText(text, width, fontSize, measure).slice(0, maxLines) };
}
