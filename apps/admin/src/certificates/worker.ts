import { drawEach, drawTogether, type Page, type Paper } from "./draw";

export type DrawRequest = { pages: Page[]; paper: Paper; isSeparate: boolean };
export type DrawResponse =
  | { type: "progress"; done: number }
  | { type: "done"; files: Uint8Array<ArrayBuffer>[] }
  | { type: "error"; message: string };

const send = (message: DrawResponse, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });

self.onmessage = async ({ data }: MessageEvent<DrawRequest>) => {
  const { pages, paper, isSeparate } = data;
  try {
    const files = (
      isSeparate
        ? await drawEach(pages, paper, (done) => {
            if (done % 10 === 0) send({ type: "progress", done });
          })
        : await drawTogether(pages, paper)
    ) as Uint8Array<ArrayBuffer>[];
    send({ type: "done", files }, files.map((file) => file.buffer));
  } catch (error) {
    send({
      type: "error",
      message: error instanceof Error ? error.message : "Drawing failed",
    });
  }
};
