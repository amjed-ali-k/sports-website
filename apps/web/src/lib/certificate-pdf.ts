import qrcode from "qrcode-generator";
import { createCanvas, loadFonts, regular, toBlob } from "./draw";

/** Long side of the image in the PDF: 300 dots per inch on A4. */
const PIXELS = 3508;
const A4_LONG_SIDE = 842;

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const fetchOk = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Status ${response.status}`);
  return response;
};

/** Browsers don't load what an SVG image links to, so put it inside. */
const inlineImages = async (source: string) => {
  const svg = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = svg.documentElement;
  if (root.nodeName !== "svg") throw new Error("Not an SVG image");
  await Promise.all(
    [...svg.querySelectorAll("image")].map(async (image) => {
      const href =
        image.getAttribute("href") ??
        image.getAttributeNS("http://www.w3.org/1999/xlink", "href");
      if (!href || href.startsWith("data:")) return;
      const blob = await fetchOk(href).then((r) => r.blob());
      image.removeAttributeNS("http://www.w3.org/1999/xlink", "href");
      image.setAttribute("href", await readAsDataUrl(blob));
    })
  );

  const box = root.getAttribute("viewBox")?.split(/[\s,]+/).map(Number);
  const width = parseFloat(root.getAttribute("width") ?? "") || box?.[2];
  const height = parseFloat(root.getAttribute("height") ?? "") || box?.[3];
  if (!width || !height) throw new Error("The certificate has no size");
  if (!box) root.setAttribute("viewBox", `0 0 ${width} ${height}`);

  // Drawn from a vector, so ask for the final size and keep it sharp.
  const scale = PIXELS / Math.max(width, height);
  const size = { width: Math.round(width * scale), height: Math.round(height * scale) };
  root.setAttribute("width", String(size.width));
  root.setAttribute("height", String(size.height));
  return { markup: new XMLSerializer().serializeToString(svg), ...size };
};

const drawQr = (
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number
) => {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  // Whole pixels, as gaps between the modules make a code hard to scan.
  const module = Math.floor(size / count);
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (qr.isDark(row, column)) {
        context.fillRect(x + column * module, y + row * module, module, module);
      }
    }
  }
  return module * count;
};

/** A PDF of one page that is filled by one JPEG image. */
export const jpegToPdf = (jpeg: Uint8Array, width: number, height: number) => {
  const scale = A4_LONG_SIDE / Math.max(width, height);
  const [w, h] = [width * scale, height * scale].map((v) => v.toFixed(2));
  const draw = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  const encoder = new TextEncoder();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : new Uint8Array(part);
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (...body: (string | Uint8Array)[]) => {
    offsets.push(length);
    add(`${offsets.length} 0 obj\n`);
    body.forEach(add);
    add("\nendobj\n");
  };

  add("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
  );
  object(
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    "\nendstream"
  );
  object(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);

  const start = length;
  add(
    `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n` +
      offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("") +
      `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
  );
  return new Blob(parts, { type: "application/pdf" });
};

/**
 * The certificate as the certificate service draws it, with a strip below that
 * tells how to check it. The strip is outside the design, so it covers nothing.
 */
export const certificatePdf = async (key: string) => {
  const source = await fetchOk(
    `${import.meta.env.VITE_API_URL}/public/certificates/image/${key}`
  ).then((r) => r.text());
  const { markup, width, height } = await inlineImages(source);

  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const verifyUrl = `${window.location.origin}/verify/${key}`;
    const strip = Math.round(Math.max(width, height) * 0.085);
    const pad = Math.round(strip * 0.12);
    await loadFonts(verifyUrl);
    const { canvas, context } = createCanvas(width, height + strip);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height + strip);
    context.drawImage(image, 0, 0, width, height);
    context.fillStyle = "#14161f";
    const size = drawQr(context, verifyUrl, pad * 2, height + pad, strip - 2 * pad);
    context.textBaseline = "middle";
    const textSize = strip * 0.17;
    const x = pad * 4 + size;
    context.font = regular(textSize);
    context.fillText("Scan to check that this certificate is real", x, height + strip * 0.38);
    context.font = regular(textSize, 500);
    context.fillText(verifyUrl, x, height + strip * 0.62, width - x - pad);

    const jpeg = await toBlob(canvas, "image/jpeg", 0.92);
    return jpegToPdf(
      new Uint8Array(await jpeg.arrayBuffer()),
      canvas.width,
      canvas.height
    );
  } finally {
    URL.revokeObjectURL(url);
  }
};
