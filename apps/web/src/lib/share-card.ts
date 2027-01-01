import type { Section } from "@/hooks/use-data";
import { condensed, createCanvas, fitText, loadFonts, regular, toBlob, wrapText } from "./draw";

export type CardData = {
  section: Section;
  /** Shown on the bib: a chest number, or the department's code for a group. */
  bib: string;
  name: string;
  /** "First in" and the program, or the other way around. */
  headline: string;
  eventName: string;
  date: string;
  organizer: string;
  footer: string;
};

const WIDTH = 1080;
const HEIGHT = 1920;
const MARGIN = 64;
const INNER = WIDTH - 2 * MARGIN;

/** A result as an image in the format of WhatsApp and Instagram stories. */
export const drawShareCard = async (data: CardData) => {
  await loadFonts(Object.values(data).join(" ") + data.section.name);
  const { canvas, context: c } = createCanvas(WIDTH, HEIGHT);
  const { base, deep, text } = data.section;

  c.fillStyle = base;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  c.fillStyle = deep;
  c.fillRect(0, HEIGHT - 190, WIDTH, 190);

  c.fillStyle = text;
  c.textBaseline = "alphabetic";
  c.font = regular(42, 500);
  const dateWidth = c.measureText(data.date).width;
  c.fillText(data.date, WIDTH - MARGIN - dateWidth, 130);
  fitText(c, data.eventName, MARGIN, 130, INNER - dateWidth - 40, 48, regular);

  // The bib
  const bib = { x: 110, y: 400, w: WIDTH - 220, h: 620, strip: 118 };
  c.save();
  c.beginPath();
  c.roundRect(bib.x, bib.y, bib.w, bib.h, 22);
  c.clip();
  c.fillStyle = "#ffffff";
  c.fillRect(bib.x, bib.y, bib.w, bib.h);
  c.fillStyle = base;
  c.fillRect(bib.x, bib.y, bib.w, bib.strip);
  c.restore();
  c.strokeStyle = "#14161f";
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(bib.x, bib.y, bib.w, bib.h, 22);
  c.stroke();

  c.textAlign = "center";
  c.fillStyle = text;
  fitText(c, data.section.name, WIDTH / 2, bib.y + 77, bib.w - 80, 54, condensed);
  c.fillStyle = "#14161f";
  c.textBaseline = "middle";
  fitText(
    c,
    data.bib,
    WIDTH / 2,
    bib.y + bib.strip + (bib.h - bib.strip) / 2 + 30,
    bib.w - 120,
    520,
    (size) => condensed(size, 800)
  );

  // The result, built upwards from the footer
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fillStyle = text;
  const nameFont = (size: number) => condensed(size, 800);
  let size = 184;
  let lines: string[];
  do {
    c.font = nameFont(size);
    lines = wrapText(c, data.name, INNER);
    size -= 8;
  } while (
    size > 60 &&
    (lines.length > 2 || lines.some((line) => c.measureText(line).width > INNER))
  );
  const lineHeight = (size + 8) * 0.98;
  let y = HEIGHT - 190 - 84;
  for (const line of lines.toReversed()) {
    c.fillText(line, MARGIN, y);
    y -= lineHeight;
  }
  fitText(c, data.headline, MARGIN, y - 4, INNER, 96, condensed);

  c.textAlign = "right";
  c.font = condensed(76, 800);
  const footerWidth = Math.min(c.measureText(data.footer).width, INNER * 0.6);
  fitText(c, data.footer, WIDTH - MARGIN, HEIGHT - 72, INNER * 0.6, 76, nameFont);
  c.textAlign = "left";
  fitText(c, data.organizer, MARGIN, HEIGHT - 76, INNER - footerWidth - 40, 44, regular);

  return toBlob(canvas, "image/png");
};
