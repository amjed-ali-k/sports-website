/** Canvas helpers shared by the share card and the certificate. */

const FAMILY = '"Anek Latin Variable", "Anek Malayalam Variable", sans-serif';

export const condensed = (size: number, weight = 700) =>
  `${weight} condensed ${size}px ${FAMILY}`;
export const regular = (size: number, weight = 600) =>
  `${weight} ${size}px ${FAMILY}`;

/** Canvas doesn't wait for web fonts, so load the faces the text needs first. */
export const loadFonts = (text: string) =>
  Promise.all(
    [condensed(40), condensed(40, 800), regular(40)].map((font) =>
      document.fonts.load(font, text)
    )
  );

export const createCanvas = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  return { canvas, context };
};

export const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No image"))),
      type,
      quality
    )
  );

/** Writes text at the largest size that fits the width, down from `size`. */
export const fitText = (
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  size: number,
  font: (size: number) => string
) => {
  context.font = font(size);
  const width = context.measureText(text).width;
  const fitted = width > maxWidth ? (size * maxWidth) / width : size;
  context.font = font(fitted);
  context.fillText(text, x, y);
  return fitted;
};

/** Lines of at most `maxWidth`, broken between words. Uses the current font. */
export const wrapText = (
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
) => {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1);
    const joined = last ? `${last} ${word}` : word;
    if (last && context.measureText(joined).width <= maxWidth) {
      lines[lines.length - 1] = joined;
    } else {
      lines.push(word);
    }
  }
  return lines;
};

export const save = (blob: Blob, fileName: string) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  // Safari still reads the URL for a moment after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
};

export const fileName = (...parts: string[]) =>
  parts
    .join("-")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
