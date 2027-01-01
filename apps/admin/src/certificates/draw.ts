import { container, image, text, type Node } from "@takumi-rs/helpers";
import qrcode from "qrcode-generator";
import { render } from "takumi-pdf";
import { DEFAULT_FONT, loadFonts } from "./fonts";

// Draws the same certificates as the `cert-image` service, for printing many at once.

/** What the API keeps of a certificate. */
export type Design = {
  width: number;
  height: number;
  fonts?: string[];
  certificateBackground?: string | null;
  certificateElements: { text?: unknown; styles: Record<string, unknown> }[];
};

/**
 * - `code`: with a strip below the design that has a QR code to check it
 * - `full`: the design on the whole page
 * - `names`: only the texts, for paper that has the design on it
 */
export type Paper = "code" | "full" | "names";

export type Page = { design: Design; verifyUrl: string };

const MM = 96 / 25.4;
const LONG = 297 * MM;
const SHORT = 210 * MM;
/** Height of the strip with the QR code. */
const STRIP = 22 * MM;

const UNITLESS = new Set(["fontWeight", "lineHeight", "opacity", "zIndex", "flex", "order"]);

/**
 * Pages are cut at the size things have before a `transform`, so each length is
 * scaled by itself.
 */
const scaleStyles = (styles: Record<string, unknown>, scale: number) =>
  Object.fromEntries(
    Object.entries(styles).map(([key, value]) => {
      if (typeof value === "number") return [key, UNITLESS.has(key) ? value : value * scale];
      if (typeof value !== "string") return [key, value];
      return [key, value.replace(/(-?[\d.]+)px/g, (_, px) => `${Number(px) * scale}px`)];
    })
  );

/** CSS reads names like `Lora:bold` only in quotes. */
const quote = (family: unknown) =>
  typeof family === "string" && !/["',]/.test(family) ? `"${family}"` : family;

const isPortrait = ({ width, height }: Design) => height > width;

const qrCode = (content: string) => {
  const qr = qrcode(0, "M");
  qr.addData(content);
  qr.make();
  const count = qr.getModuleCount();
  let path = "";
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (qr.isDark(row, column)) path += `M${column} ${row}h1v1h-1z`;
    }
  }
  return new TextEncoder().encode(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${count}" height="${count}" viewBox="0 0 ${count} ${count}"><path d="${path}"/></svg>`
  );
};

const drawStrip = (verifyUrl: string) =>
  container({
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
      height: STRIP,
      color: "#14161f",
      fontFamily: quote(DEFAULT_FONT) as string,
      fontSize: 13,
    },
    children: [
      image({ src: verifyUrl, width: STRIP * 0.72, height: STRIP * 0.72 }),
      container({
        style: { display: "flex", flexDirection: "column", gap: 4 },
        children: [
          // Each in a box of its own, or they end up on one line.
          container({
            children: [text({ text: "Scan to check that this certificate is real" })],
          }),
          container({ children: [text({ text: verifyUrl })] }),
        ],
      }),
    ],
  });

const drawPage = ({ design, verifyUrl }: Page, paper: Paper, index: number): Node => {
  const [pageWidth, pageHeight] = isPortrait(design) ? [SHORT, LONG] : [LONG, SHORT];
  const room = paper === "code" ? pageHeight - STRIP : pageHeight;
  const scale = Math.min(pageWidth / design.width, room / design.height);
  const width = design.width * scale;
  const height = design.height * scale;
  const background = paper !== "names" && design.certificateBackground;

  return container({
    style: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: paper === "code" ? "flex-start" : "center",
      width: pageWidth,
      height: pageHeight,
      overflow: "hidden",
      breakInside: "avoid",
      breakBefore: index > 0 ? "page" : undefined,
    } as Node["style"],
    children: [
      container({
        style: {
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          flexShrink: 0,
          width,
          height,
          overflow: "hidden",
          fontFamily: quote(DEFAULT_FONT) as string,
          fontSize: 32 * scale,
        },
        children: [
          ...(background
            ? [
                image({
                  src: background,
                  width,
                  height,
                  style: { position: "absolute", top: 0, left: 0, width, height },
                }),
              ]
            : []),
          ...design.certificateElements.map(({ text: content, styles }) =>
            text({
              text: String(content ?? ""),
              style: {
                // Designs were placed with this margin around each line, whatever its size.
                margin: `${32 * scale}px 0`,
                // The fonts have one weight each, so don't thicken them.
                fontSynthesis: "none",
                ...scaleStyles(styles, scale),
                fontFamily: quote(styles.fontFamily ?? DEFAULT_FONT),
              } as Node["style"],
            })
          ),
        ],
      }),
      ...(paper === "code" ? [drawStrip(verifyUrl)] : []),
    ],
  });
};

const backgrounds = new Map<string, Promise<ArrayBuffer>>();

/** Each background is loaded once, however many certificates have it. */
const loadBackground = (url: string) => {
  let data = backgrounds.get(url);
  if (!data) {
    data = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`Status ${response.status}`);
      return response.arrayBuffer();
    });
    data = data.catch(() => {
      backgrounds.delete(url);
      throw new Error("The background of the certificate could not be loaded");
    });
    backgrounds.set(url, data);
  }
  return data;
};

/** One PDF with an A4 page for each certificate. All have to be portrait, or none. */
const drawFile = async (pages: Page[], paper: Paper) => {
  const urls = new Set(
    paper === "names" ? [] : pages.flatMap(({ design }) => design.certificateBackground || [])
  );
  const images = await Promise.all(
    [...urls].map(async (src) => ({ src, data: await loadBackground(src) }))
  );
  if (paper === "code") {
    for (const { verifyUrl } of pages) {
      images.push({ src: verifyUrl, data: qrCode(verifyUrl).buffer as ArrayBuffer });
    }
  }
  const [width, height] = isPortrait(pages[0].design) ? [SHORT, LONG] : [LONG, SHORT];
  let pageCount = 0;
  const pdf = await render(
    container({
      style: { width },
      children: pages.map((page, index) => drawPage(page, paper, index)),
    }),
    {
      size: { width, height },
      margin: 0,
      fonts: await loadFonts(pages.flatMap(({ design }) => design.fonts ?? [])),
      images,
      lang: "en",
      metadata: { title: "Certificates" },
      // A name may hold a character its font doesn't have.
      uncoveredText: "placeholder",
      onLayout: (layout) => {
        pageCount = layout.pageCount;
      },
    }
  );
  // Better no file than one that wastes paper.
  if (pageCount !== pages.length) {
    throw new Error("A certificate didn't fit on its page");
  }
  return pdf;
};

/** All certificates as few files as their directions allow: one, or two. */
export const drawTogether = async (pages: Page[], paper: Paper) => {
  const groups = [
    pages.filter(({ design }) => !isPortrait(design)),
    pages.filter(({ design }) => isPortrait(design)),
  ].filter((group) => group.length > 0);
  const files = [];
  for (const group of groups) files.push(await drawFile(group, paper));
  return files;
};

export const drawEach = async (
  pages: Page[],
  paper: Paper,
  onProgress: (done: number) => void
) => {
  const files = [];
  for (const page of pages) {
    files.push(await drawFile([page], paper));
    onProgress(files.length);
  }
  return files;
};
