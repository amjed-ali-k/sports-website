/** For departments that have no colour set yet. */
const FALLBACK = ["#1f4fe0", "#d4331a", "#f5b800", "#0a7f4f", "#7a3fc4", "#0b7c8f"];

const INK = "#14161f";
const PAPER = "#ffffff";

const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

const mix = (hex: string, other: string, amount: number) => {
  const to = channels(other);
  return `#${channels(hex)
    .map((value, i) => Math.round(value + (to[i] - value) * amount))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
};

export type Palette = { base: string; deep: string; text: string };

/** A department's colour, a deeper shade of it, and a text colour that reads on both. */
export const palette = (color: string | null | undefined, id: number): Palette => {
  const base = /^#[0-9a-f]{6}$/i.test(color ?? "")
    ? color!.toLowerCase()
    : FALLBACK[id % FALLBACK.length];
  const text = contrast(base, PAPER) >= contrast(base, INK) ? PAPER : INK;
  // Towards the text colour's opposite, so that the text stays readable.
  return { base, text, deep: text === PAPER ? mix(base, "#000000", 0.24) : mix(base, "#000000", 0.13) };
};
